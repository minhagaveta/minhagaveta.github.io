// Glossário e explicações para leigos.
import { h } from './ui.js';
export const TELAS = {};
/** Termo com botão ⓘ que explica em linguagem simples. `id` é a chave do glossário; `texto` o que aparece na tela. */
export function termo(id, texto) { return h('span', null, texto || id); }
