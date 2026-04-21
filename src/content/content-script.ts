/**
 * content-script.ts — entry point
 *
 * No Angular, no custom elements. Just starts the injector which builds
 * all UI with plain DOM + Shadow DOM.
 */

import { initInjector } from './injector';

initInjector();
