// o teste roda como se fosse 19/01/2027, com o mês já andando
const D = Date, falta = D.UTC(2027, 0, 19, 17, 5) - D.now();
globalThis.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + falta); } static now() { return D.now() + falta; } };
