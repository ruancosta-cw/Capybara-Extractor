'use strict';

const criarZipCatalogo = (() => {
  const codificador = new TextEncoder();
  const tabela = Uint32Array.from({ length: 256 }, (_, indice) => {
    let resto = indice;
    for (let bit = 0; bit < 8; bit++) {
      resto = (resto >>> 1) ^ (resto & 1 ? 0xedb88320 : 0);
    }
    return resto;
  });

  function crc32(dados) {
    let crc = 0xffffffff;
    for (const byte of dados) {
      crc = (crc >>> 8) ^ tabela[(crc ^ byte) & 0xff];
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function cabecalho(tamanho, assinatura) {
    const dados = new Uint8Array(tamanho);
    const view = new DataView(dados.buffer);
    view.setUint32(0, assinatura, true);
    return { dados, view };
  }

  return function criarZip(arquivos) {
    const conteudo = [];
    const diretorio = [];
    let posicao = 0;
    let tamanhoDiretorio = 0;
    if (arquivos.length > 65535) throw new Error('O ZIP excede o limite de arquivos.');

    for (const [caminho, valor] of arquivos) {
      const nome = codificador.encode(caminho);
      const dados = typeof valor === 'string' ? codificador.encode(valor) : valor;
      const crc = crc32(dados);
      const local = cabecalho(30, 0x04034b50);
      local.view.setUint16(4, 20, true);
      local.view.setUint16(6, 0x0800, true);
      local.view.setUint16(12, 33, true);
      local.view.setUint32(14, crc, true);
      local.view.setUint32(18, dados.length, true);
      local.view.setUint32(22, dados.length, true);
      local.view.setUint16(26, nome.length, true);
      conteudo.push(local.dados, nome, dados);

      const central = cabecalho(46, 0x02014b50);
      central.view.setUint16(4, 20, true);
      central.view.setUint16(6, 20, true);
      central.view.setUint16(8, 0x0800, true);
      central.view.setUint16(14, 33, true);
      central.view.setUint32(16, crc, true);
      central.view.setUint32(20, dados.length, true);
      central.view.setUint32(24, dados.length, true);
      central.view.setUint16(28, nome.length, true);
      central.view.setUint32(42, posicao, true);
      diretorio.push(central.dados, nome);

      posicao += local.dados.length + nome.length + dados.length;
      tamanhoDiretorio += central.dados.length + nome.length;
      if (posicao + tamanhoDiretorio + 22 > 0xffffffff) {
        throw new Error('O ZIP excede o limite de tamanho.');
      }
    }

    const fim = cabecalho(22, 0x06054b50);
    fim.view.setUint16(8, arquivos.length, true);
    fim.view.setUint16(10, arquivos.length, true);
    fim.view.setUint32(12, tamanhoDiretorio, true);
    fim.view.setUint32(16, posicao, true);
    return new Blob([...conteudo, ...diretorio, fim.dados], { type: 'application/zip' });
  };
})();
