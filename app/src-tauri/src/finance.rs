// Aba Finanças: lê o SQLite do projeto "financeiro" (sync Pluggy + MCP, fora do Painel) e conversa
// com o Claude Code headless naquele diretório. Pasta do projeto em kv 'fin:dir'.
// Escritas aqui: só correções do usuário (categoria/empresa) e respostas às perguntas.
use crate::db::{kv_read, Db};
use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;
use serde_json::{json, Value};
use std::path::PathBuf;
use tauri::State;

type R<T> = Result<T, String>;
fn e<E: std::fmt::Display>(err: E) -> String {
    err.to_string()
}

fn dir(db: &State<Db>) -> R<PathBuf> {
    let d = kv_read(&*db.0.lock().map_err(e)?, "fin:dir").unwrap_or_default();
    if d.trim().is_empty() {
        return Err("Configure a pasta do financeiro em ⚙ → Finanças.".into());
    }
    Ok(PathBuf::from(d.trim()))
}

fn open(db: &State<Db>) -> R<Connection> {
    let p = dir(db)?.join("data").join("financeiro.db");
    if !p.exists() {
        return Err(format!("Banco não encontrado em {} (rode o sync uma vez).", p.display()));
    }
    let c = Connection::open(p).map_err(e)?;
    c.busy_timeout(std::time::Duration::from_secs(5)).map_err(e)?;
    Ok(c)
}

fn now() -> String {
    chrono::Local::now().format("%Y-%m-%dT%H:%M:%S").to_string() // mesmo formato do Python (isoformat)
}

/// Linhas de uma consulta como objetos JSON (colunas → chaves).
fn rows(c: &Connection, sql: &str, p: impl rusqlite::Params) -> R<Vec<Value>> {
    let mut s = c.prepare(sql).map_err(e)?;
    let names: Vec<String> = s.column_names().map(|n| n.to_string()).collect();
    let out = s
        .query_map(p, |r| {
            let mut m = serde_json::Map::new();
            for (i, n) in names.iter().enumerate() {
                let v = match r.get_ref(i)? {
                    rusqlite::types::ValueRef::Null => Value::Null,
                    rusqlite::types::ValueRef::Integer(x) => json!(x),
                    rusqlite::types::ValueRef::Real(x) => json!(x),
                    rusqlite::types::ValueRef::Text(t) => json!(String::from_utf8_lossy(t)),
                    rusqlite::types::ValueRef::Blob(_) => Value::Null,
                };
                m.insert(n.clone(), v);
            }
            Ok(Value::Object(m))
        })
        .map_err(e)?;
    out.collect::<Result<_, _>>().map_err(e)
}

fn meta(c: &Connection, k: &str) -> Option<String> {
    c.query_row("SELECT valor FROM meta WHERE chave=?1", [k], |r| r.get(0)).optional().ok().flatten()
}

/// Resumo de um ciclo de fatura ('' = o mais recente com transações).
#[tauri::command]
pub fn fin_summary(db: State<Db>, ciclo: String) -> R<Value> {
    let c = open(&db)?;
    let ciclos: Vec<String> = c
        .prepare("SELECT DISTINCT ciclo FROM transactions ORDER BY ciclo DESC LIMIT 24")
        .map_err(e)?
        .query_map([], |r| r.get(0))
        .map_err(e)?
        .collect::<Result<_, _>>()
        .map_err(e)?;
    // padrão: fatura em aberto (o sync grava em meta 'ciclo_atual'); ciclos futuros = parcelas já lançadas
    let ciclo = if !ciclo.is_empty() { ciclo } else { meta(&c, "ciclo_atual").or_else(|| ciclos.first().cloned()).unwrap_or_default() };
    let anterior = ciclos.iter().find(|x| **x < ciclo).cloned().unwrap_or_default();

    let fatura = rows(
        &c,
        "SELECT -COALESCE(SUM(t.valor),0) AS total, -COALESCE(SUM(CASE WHEN t.empresa=1 THEN t.valor END),0) AS empresa,
                SUM(t.status='PENDING') AS pendentes, COUNT(*) AS n
         FROM transactions t JOIN accounts a ON a.id=t.account_id
         WHERE a.tipo='cartao' AND t.ciclo=?1 AND t.ignorada=0",
        [&ciclo],
    )?;
    let conta = rows(
        &c,
        "SELECT COALESCE(SUM(CASE WHEN valor>0 THEN valor END),0) AS entradas, -COALESCE(SUM(CASE WHEN valor<0 THEN valor END),0) AS saidas
         FROM transactions t LEFT JOIN accounts a ON a.id=t.account_id
         WHERE t.ciclo=?1 AND t.ignorada=0 AND (a.tipo IS NULL OR a.tipo='conta')",
        [&ciclo],
    )?;
    // por cartão no ciclo; vencimento = dia do último vencimento conhecido, no mês do ciclo
    let cartao = rows(
        &c,
        "SELECT a.nome, a.numero, -COALESCE(SUM(t.valor),0) AS total,
                CASE WHEN a.vencimento IS NOT NULL THEN ?1||'-'||substr(a.vencimento,9,2) END AS vencimento
         FROM accounts a LEFT JOIN transactions t ON t.account_id=a.id AND t.ciclo=?1 AND t.ignorada=0
         WHERE a.tipo='cartao' GROUP BY a.id HAVING COUNT(t.id)>0 ORDER BY total DESC",
        [&ciclo],
    )?;
    // gastos (saídas) por categoria no ciclo e no anterior; empresa separada
    let categorias = rows(
        &c,
        "SELECT COALESCE(c.grupo,'Sem categoria') AS grupo, COALESCE(c.nome,'') AS nome,
                -SUM(CASE WHEN t.ciclo=?1 THEN t.valor ELSE 0 END) AS total,
                -SUM(CASE WHEN t.ciclo=?2 THEN t.valor ELSE 0 END) AS anterior,
                -SUM(CASE WHEN t.ciclo=?1 AND t.empresa=1 THEN t.valor ELSE 0 END) AS empresa
         FROM transactions t LEFT JOIN categories c ON c.id=t.category_id
         WHERE t.ciclo IN (?1, ?2) AND t.ignorada=0 AND t.valor<0
         GROUP BY t.category_id ORDER BY total DESC",
        params![ciclo, anterior],
    )?;
    let perguntas: i64 = c.query_row("SELECT COUNT(*) FROM questions WHERE respondida_em IS NULL", [], |r| r.get(0)).map_err(e)?;
    Ok(json!({
        "ciclo": ciclo, "anterior": anterior, "ciclos": ciclos,
        "fatura": fatura.into_iter().next(), "conta": conta.into_iter().next(), "cartoes": cartao,
        "categorias": categorias, "perguntas": perguntas,
        "ultimo_sync": meta(&c, "ultimo_sync"), "consentimento_expira": meta(&c, "consentimento_expira"),
    }))
}

#[tauri::command]
pub fn fin_transactions(db: State<Db>, limit: i64, texto: String) -> R<Vec<Value>> {
    let c = open(&db)?;
    rows(
        &c,
        "SELECT t.id, t.data, t.descricao, t.nome, t.valor, t.parcela, t.total_parcelas, t.status, t.empresa, t.ignorada,
                t.category_id, c.grupo, c.nome AS categoria, t.categorizada_por, t.nota, a.tipo AS conta,
                EXISTS(SELECT 1 FROM questions q WHERE q.transaction_id=t.id AND q.respondida_em IS NULL) AS pergunta
         FROM transactions t LEFT JOIN categories c ON c.id=t.category_id LEFT JOIN accounts a ON a.id=t.account_id
         WHERE t.data<=date('now','localtime') AND (?2='' OR t.descricao LIKE '%'||?2||'%' OR c.nome LIKE '%'||?2||'%' OR c.grupo LIKE '%'||?2||'%')
         ORDER BY t.data DESC, t.criada_em DESC LIMIT ?1",
        params![limit, texto],
    )
}

#[tauri::command]
pub fn fin_categories(db: State<Db>) -> R<Vec<Value>> {
    rows(&open(&db)?, "SELECT id, grupo, nome FROM categories ORDER BY grupo, nome", [])
}

/// Correção do usuário: categoria e/ou empresa. Vira aprendizado na próxima rotina do Claude.
#[tauri::command]
pub fn fin_set(db: State<Db>, id: String, category: Option<i64>, empresa: bool) -> R<()> {
    let c = open(&db)?;
    c.execute(
        "UPDATE transactions SET category_id=?2, empresa=?3, categorizada_por='usuario', atualizada_em=?4 WHERE id=?1",
        params![id, category, empresa, now()],
    )
    .map(|_| ())
    .map_err(e)
}

#[tauri::command]
pub fn fin_questions(db: State<Db>) -> R<Vec<Value>> {
    rows(
        &open(&db)?,
        "SELECT q.id, q.pergunta, q.opcoes, COALESCE(t.nome, t.descricao) AS descricao, t.valor, t.data FROM questions q
         JOIN transactions t ON t.id=q.transaction_id WHERE q.respondida_em IS NULL ORDER BY t.data DESC",
        [],
    )
}

#[tauri::command]
pub fn fin_answer(db: State<Db>, id: i64, option: usize) -> R<()> {
    let mut c = open(&db)?;
    let (tx, opcoes): (String, String) =
        c.query_row("SELECT transaction_id, opcoes FROM questions WHERE id=?1", [id], |r| Ok((r.get(0)?, r.get(1)?))).map_err(e)?;
    let o = serde_json::from_str::<Vec<Value>>(&opcoes).map_err(e)?.into_iter().nth(option).ok_or("opção inválida")?;
    let label = o["label"].as_str().unwrap_or("").to_string();
    let empresa = o.get("empresa").and_then(Value::as_bool);
    let t = c.transaction().map_err(e)?;
    let n = now();
    t.execute("UPDATE questions SET resposta=?2, respondida_em=?3 WHERE id=?1", params![id, label, n]).map_err(e)?;
    t.execute(
        "UPDATE transactions SET category_id=?2, empresa=COALESCE(?3, empresa), categorizada_por='usuario', atualizada_em=?4 WHERE id=?1",
        params![tx, o["category_id"].as_i64(), empresa, n],
    )
    .map_err(e)?;
    t.commit().map_err(e)
}

#[derive(Serialize)]
pub struct ChatReply {
    text: String,
    session: Option<String>,
}

/// Uma mensagem ao Claude Code headless (assinatura do usuário) com o MCP do financeiro.
/// `session` continua a conversa anterior. A mensagem vai por stdin (sem problemas de aspas no .cmd).
#[tauri::command]
pub async fn fin_chat(db: State<'_, Db>, message: String, session: Option<String>) -> R<ChatReply> {
    use std::io::Write;
    use std::process::{Command, Stdio};
    let cwd = dir(&db)?;
    tauri::async_runtime::spawn_blocking(move || {
        let mut cmd = Command::new(if cfg!(windows) { "claude.cmd" } else { "claude" });
        cmd.current_dir(&cwd)
            .args(["-p", "--output-format", "json", "--mcp-config", ".mcp.json", "--strict-mcp-config", "--allowedTools", "mcp__financeiro"])
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        if let Some(s) = session.filter(|s| !s.is_empty()) {
            cmd.args(["--resume", &s]);
        }
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        }
        let mut child = cmd.spawn().map_err(|err| format!("claude não encontrado no PATH ({err})"))?;
        child.stdin.take().ok_or("stdin")?.write_all(message.as_bytes()).map_err(e)?;
        let out = child.wait_with_output().map_err(e)?;
        let v: Value = serde_json::from_slice(&out.stdout)
            .map_err(|_| format!("claude falhou: {}", String::from_utf8_lossy(&out.stderr).trim()))?;
        Ok(ChatReply {
            text: v["result"].as_str().unwrap_or("(sem resposta)").to_string(),
            session: v["session_id"].as_str().map(String::from),
        })
    })
    .await
    .map_err(e)?
}
