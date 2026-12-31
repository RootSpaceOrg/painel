import { mount } from 'svelte';
import '../app.css';
import Mobile from './Mobile.svelte';

export default mount(Mobile, { target: document.getElementById('app')! });
