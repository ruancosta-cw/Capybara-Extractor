'use strict';

function slugCloudinary(texto, limite) {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, limite).replace(/-+$/, '');
}

async function hashCloudinary(conteudo) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', conteudo));
  return Array.from(bytes.slice(0, 8), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function prepararFotoCloudinary(foto) {
  if (foto.extensao === 'jpg' || foto.extensao === 'png') {
    const mime = foto.extensao === 'jpg' ? 'image/jpeg' : 'image/png';
    return { extensao: foto.extensao, blob: new Blob([foto.dados], { type: mime }) };
  }

  const bitmap = await createImageBitmap(new Blob([foto.dados]));
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const contexto = canvas.getContext('2d', { alpha: false });
    contexto.fillStyle = '#fff';
    contexto.fillRect(0, 0, canvas.width, canvas.height);
    contexto.drawImage(bitmap, 0, 0);
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
    if (blob.type !== 'image/jpeg') throw new Error('Não foi possível converter a foto para JPG.');
    return { extensao: 'jpg', blob };
  } finally {
    bitmap.close();
  }
}

async function publicarFotosCloudinary(produtos, nomeCliente, atualizar) {
  const texto = new TextEncoder();
  const cliente = slugCloudinary(nomeCliente, 65) || 'cliente';
  const idCliente = await hashCloudinary(texto.encode(nomeCliente.normalize('NFC').toLowerCase()));
  const falhas = [];
  let enviadas = 0;
  const fila = produtos.flatMap((produto) => fotosDoItem(produto).map((foto, indice) => ({ produto, foto, indice })));

  for (const [posicao, { produto, foto, indice }] of fila.entries()) {
    atualizar('Enviando foto ' + (posicao + 1) + ' de ' + fila.length + ' ao Cloudinary…');
    try {
      const { blob, extensao } = await prepararFotoCloudinary(foto);
      if (blob.size > 10 * 1024 * 1024) throw new Error('Foto acima de 10 MB.');
      const item = await hashCloudinary(texto.encode(produto.chaveCatalogo));
      const conteudo = await hashCloudinary(foto.dados);
      const nome = (slugCloudinary(produto.nome, 70) || 'produto') + '-' + (indice + 1)
        + '-' + idCliente + '-' + item + '-' + conteudo + '.' + extensao;
      const dados = await new Promise((resolve, reject) => {
        const leitor = new FileReader();
        leitor.onload = () => resolve(leitor.result);
        leitor.onerror = () => reject(leitor.error);
        leitor.readAsDataURL(blob);
      });
      const resultado = await chrome.runtime.sendMessage({ acao: 'enviar-foto-cloudinary', cliente, nome, dados });
      if (!resultado?.url) throw new Error(resultado?.erro || 'O Cloudinary não devolveu o link.');
      produto.urlCloudinary ??= resultado.url;
      enviadas++;
    } catch (erro) {
      falhas.push({ produto: produto.nome, indice: indice + 1, motivo: erro.message });
    }
  }
  return { enviadas, falhas };
}

function fotosDoItem(item) {
  return [...(item.imagens?.values() ?? [])].sort((a, b) => a.ordem - b.ordem);
}
