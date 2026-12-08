/* preparar-node.mjs — ajustes para o pdf.js rodar quieto no Node do Termux (importar antes de tudo) */

// pdf.js 4.x usa Promise.withResolvers (Node 22+); Termux com Node mais antigo ganha o polyfill
if (typeof Promise.withResolvers !== 'function') {
  Promise.withResolvers = function withResolvers() {
    let resolve; let reject;
    const promise = new Promise((ok, falha) => { resolve = ok; reject = falha; });
    return { promise, resolve, reject };
  };
}

// o pdf.js avisa "use the legacy build" ao carregar no Node; a leitura de texto funciona igual
const logOriginal = console.log;
console.log = (...a) => {
  if (typeof a[0] === 'string' && a[0].includes('Please use the `legacy` build')) return;
  logOriginal(...a);
};
