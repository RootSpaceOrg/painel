import { mount } from 'svelte';
import '../app.css';
import Mobile from './Mobile.svelte';

document.documentElement.classList.add('dentro');

export default mount(Mobile, { target: document.getElementById('app')! });
