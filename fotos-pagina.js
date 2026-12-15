(() => {
  'use strict';
  const prefixoBlob = 'blob:' + location.origin + '/';

  window.addEventListener('message', async (evento) => {
    const pedido = evento.data;
    if (evento.source !== window || evento.origin !== location.origin
      || pedido?.canal !== 'cardapio-web:foto-pedido'
      || typeof pedido.id !== 'string' || typeof pedido.url !== 'string'
      || !pedido.url.startsWith(prefixoBlob)) return;

    const resposta = { canal: 'cardapio-web:foto-resposta', id: pedido.id };
    try {
      const arquivo = await fetch(pedido.url, {
        signal: AbortSignal.timeout(15000),
        redirect: 'error'
      });
      if (!arquivo.ok) throw new Error('O WhatsApp não disponibilizou a foto.');
      resposta.mime = arquivo.headers.get('content-type') ?? '';
      resposta.bytes = await arquivo.arrayBuffer();
      window.postMessage(resposta, location.origin, [resposta.bytes]);
    } catch (erro) {
      window.postMessage({ ...resposta, erro: erro.message }, location.origin);
    }
  });
})();
