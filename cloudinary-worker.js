'use strict';

importScripts('cloudinary-config.js');

const limiteCloudinary = 10 * 1024 * 1024;

async function enviarCloudinary(pedido) {
  const { cloudinary } = await chrome.storage.local.get('cloudinary');
  const config = configuracaoCloudinary(cloudinary);

  const prefixo = /^data:image\/(jpeg|png);base64,/.exec(pedido.dados);
  if (!prefixo || pedido.dados.length > Math.ceil(limiteCloudinary / 3) * 4 + 40
    || !/^[a-z0-9-]{1,65}$/.test(pedido.cliente ?? '')
    || !/^[a-z0-9-]{1,128}\.(jpg|png)$/.test(pedido.nome ?? '')) {
    throw new Error('Foto, nome ou pasta inválidos.');
  }
  const extensao = prefixo[1] === 'jpeg' ? 'jpg' : 'png';
  if (!pedido.nome.endsWith('.' + extensao)) throw new Error('O formato não corresponde ao nome da foto.');
  const binario = atob(pedido.dados.slice(prefixo[0].length));
  if (binario.length > limiteCloudinary) throw new Error('Foto acima de 10 MB.');

  const bytes = Uint8Array.from(binario, (byte) => byte.charCodeAt(0));
  const pasta = 'img_cardapioweb_wpp/' + pedido.cliente;
  const id = pedido.nome.slice(0, -(extensao.length + 1));
  const form = new FormData();
  form.set('file', new Blob([bytes], { type: 'image/' + prefixo[1] }), pedido.nome);
  form.set('upload_preset', config.preset);
  form.set(config.pastas === 'dinamico' ? 'asset_folder' : 'folder', pasta);
  form.set('public_id', config.pastas === 'dinamico' ? pasta + '/' + id : id);

  const resposta = await fetch('https://api.cloudinary.com/v1_1/' + config.cloud + '/image/upload', {
    method: 'POST',
    body: form,
    redirect: 'error',
    signal: AbortSignal.timeout(24000)
  });
  const resultado = await resposta.json().catch(() => ({}));
  if (!resposta.ok) {
    const detalhe = resultado.error?.message || 'HTTP ' + resposta.status;
    throw new Error('Cloudinary: ' + String(detalhe).slice(0, 200));
  }
  const url = new URL(resultado.secure_url);
  if (url.origin !== 'https://res.cloudinary.com'
    || !url.pathname.startsWith('/' + config.cloud + '/image/upload/')
    || url.username || url.password) {
    throw new Error('O Cloudinary devolveu um link fora da entrega pública esperada.');
  }
  return url.href;
}

chrome.runtime.onMessage.addListener((pedido, origem, responder) => {
  if (pedido?.acao !== 'enviar-foto-cloudinary' || origem.id !== chrome.runtime.id
    || origem.frameId !== 0 || !origem.url?.startsWith('https://web.whatsapp.com/')
    || typeof pedido.dados !== 'string') return;
  enviarCloudinary(pedido).then((url) => responder({ url }), (erro) => responder({ erro: erro.message }));
  return true;
});
