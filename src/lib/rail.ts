// The icon rail's collapse (v163), kept in this browser. A plain module: the root layout (a Server Component) puts the
// script in the page's <head>, and the rail reads the key.

/** Where the collapse is kept in this browser. */
export const RAIL_KEY = 'ap.next.rail'

/** The root layout's script: before the first paint, a collapsed sidebar stays collapsed (html[data-rail]). */
export const RAIL_SCRIPT = `(function(){try{if(localStorage.getItem(${JSON.stringify(RAIL_KEY)})==='1')document.documentElement.setAttribute('data-rail','')}catch(e){}})()`
