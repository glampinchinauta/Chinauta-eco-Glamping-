// Pruebas del "atrás" del celular dentro de las ventanas emergentes (src/utils/backButton.ts).
// Se usa un historial de navegador simulado. Ejecutar con: npx tsx tests/back-button.test.ts
import assert from "node:assert/strict";

// ---- Navegador simulado: pila de historial + popstate asíncrono, como en un navegador real ----
const entries: { state: unknown }[] = [{ state: null }];
let index = 0;
const listeners: (() => void)[] = [];
const fakeWindow = {
  history: {
    get length() { return entries.length; },
    get state() { return entries[index].state; },
    pushState(state: unknown) { entries.splice(index + 1); entries.push({ state }); index++; },
    back() { if (index > 0) { index--; queueMicrotask(() => listeners.forEach((l) => l())); } },
  },
  addEventListener(type: string, fn: () => void) { if (type === "popstate") listeners.push(fn); },
};
(globalThis as any).window = fakeWindow;

const { registerBackHandler } = await import("../src/utils/backButton");

const tick = () => new Promise<void>((r) => setTimeout(r, 0));
const pressBack = async () => { fakeWindow.history.back(); await tick(); };
const guards = () => entries.slice(0, index + 1).filter((e) => (e.state as any)?.ecoBackGuard).length;

const cases: [string, () => Promise<void>][] = [
  ["abrir una ventana deja una sola guarda en el historial", async () => {
    const off = registerBackHandler(() => {});
    await tick();
    assert.equal(guards(), 1);
    off(); await tick();
    assert.equal(guards(), 0, "al cerrar se retira la guarda");
    assert.equal(index, 0);
  }],

  ["'atrás' retrocede pasos y al final cierra, sin salir del sitio", async () => {
    let step = 3; let open = true;
    const off = registerBackHandler(() => { open = false; }, () => { if (step > 1) { step--; return true; } return false; });
    await tick();
    await pressBack(); assert.equal(step, 2); assert.equal(open, true); assert.equal(guards(), 1);
    await pressBack(); assert.equal(step, 1); assert.equal(open, true); assert.equal(guards(), 1);
    await pressBack(); assert.equal(open, false, "en el paso 1 cierra la ventana");
    assert.equal(index, 0, "sigue en la página original, no salió del sitio");
    assert.equal(guards(), 0);
    off(); await tick();
    assert.equal(index, 0);
  }],

  ["cerrar con el botón de la pantalla no deja entradas de más", async () => {
    const off = registerBackHandler(() => {});
    await tick();
    off(); await tick(); // el visitante pulsó la X
    assert.equal(index, 0);
    assert.equal(guards(), 0);
  }],

  ["pasar de una ventana a otra en el mismo instante no apila guardas", async () => {
    const offA = registerBackHandler(() => {});
    await tick();
    const lenBefore = index;
    offA();
    const offB = registerBackHandler(() => {}); // se abre otra justo al cerrar la primera
    await tick();
    assert.equal(index, lenBefore, "la guarda se reutiliza");
    assert.equal(guards(), 1);
    offB(); await tick();
    assert.equal(index, 0);
  }],

  ["con dos ventanas apiladas, 'atrás' actúa primero sobre la de arriba", async () => {
    const closed: string[] = [];
    const offA = registerBackHandler(() => closed.push("A"));
    const offB = registerBackHandler(() => closed.push("B"));
    await tick();
    await pressBack();
    assert.deepEqual(closed, ["B"]);
    assert.equal(guards(), 1, "queda la guarda para la ventana de abajo");
    offB(); await tick();
    await pressBack();
    assert.deepEqual(closed, ["B", "A"]);
    assert.equal(index, 0);
    offA(); await tick();
  }],

  ["si la ventana consume el 'atrás' (p. ej. enviando), no se cierra", async () => {
    let closed = false;
    const off = registerBackHandler(() => { closed = true; }, () => true);
    await tick();
    await pressBack();
    assert.equal(closed, false);
    assert.equal(guards(), 1);
    off(); await tick();
    assert.equal(index, 0);
  }],
];

let failed = 0;
for (const [name, fn] of cases) {
  try { await fn(); console.log("  ✓", name); }
  catch (e) { failed++; console.log("  ✗", name, "\n   ", (e as Error).message); }
}
console.log(failed ? `\n${failed} prueba(s) con fallos` : `\n${cases.length} pruebas pasaron`);
process.exit(failed ? 1 : 0);
