(() => {
  'use strict';

  const seletorTitulo = 'h1, h2, h3, [role="heading"]';
  const seletorNome = '[role="gridcell"]';
  const seletorImagem = 'img[src], [style*="background-image"]';
  const tipos = new Map([
    ['image/jpeg', 'jpg'],
    ['image/png', 'png'],
    ['image/webp', 'webp'],
    ['image/avif', 'avif'],
    ['image/gif', 'gif'],
    ['image/bmp', 'bmp']
  ]);
  const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const limpar = (texto) => texto?.replace(/\s+/g, ' ').trim() ?? '';

  function rotulo(elemento) {
    return limpar(elemento.getAttribute('aria-label') || elemento.textContent);
  }

  function visivel(elemento) {
    const caixa = elemento.getBoundingClientRect();
    return caixa.height > 0 && caixa.width > 0 && getComputedStyle(elemento).visibility !== 'hidden';
  }

  function painelCatalogo() {
    const titulo = [...document.querySelectorAll(seletorTitulo)]
      .find((elemento) => /^(catálogo|catalog)$/i.test(rotulo(elemento)) && visivel(elemento));
    if (!titulo) return null;

    for (let painel = titulo.parentElement; painel && painel !== document.body; painel = painel.parentElement) {
      const caixa = painel.getBoundingClientRect();
      if (caixa.width > 0 && caixa.width <= Math.min(innerWidth, 750)
        && painel.querySelector(seletorNome)) return painel;
    }
    return null;
  }

  function cartoes(painel) {
    const encontrados = new Set();
    return [...painel.querySelectorAll(seletorNome)].flatMap((celula) => {
      const cartao = celula.closest('[role="button"], button');
      const nome = rotulo(celula);
      if (!nome || !cartao || !visivel(cartao) || encontrados.has(cartao)) return [];
      const temCarrinho = [...cartao.querySelectorAll('button, [role="button"]')]
        .some((botao) => /^(adicionar( ao carrinho| item)?|add( to cart| \d+ items?)?)$/i.test(rotulo(botao)));
      if (!temCarrinho && !cartao.querySelector(seletorImagem)) return [];
      encontrados.add(cartao);
      return [{ nome, cartao, categoria: categoriaDoCartao(cartao, painel) }];
    });
  }

  function categoriaDoCartao(cartao, painel) {
    for (let grupo = cartao.parentElement; grupo && grupo !== painel; grupo = grupo.parentElement) {
      if (!grupo.matches('section, [role="group"], [role="region"]')) continue;
      const rotuloGrupo = limpar(grupo.getAttribute('aria-label'));
      const heading = grupo.querySelector(':scope > h3, :scope > h4, :scope > [role="heading"]');
      const categoria = rotuloGrupo || (heading ? rotulo(heading) : '');
      if (categoria && !/^(catálogo|catalog)$/i.test(categoria)) return categoria;
    }
    return 'Cardápio';
  }

  function nomeArquivo(nome) {
    const seguro = limpar(nome).normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
      .replace(/\s+/g, ' ').slice(0, 110).replace(/[. ]+$/g, '');
    return seguro || 'Produto';
  }

  function detalhes(nome, cartao) {
    const { partesDescricao, ...precos } = lerPrecosCardapio(nome, cartao.innerText);
    const aviso = /^(nosso cardápio|our menu)$/i.test(nome);
    const adicionais = aviso ? {} : lerComplementosCardapio(partesDescricao);
    return { nome, ...precos, ...adicionais, aviso };
  }

  function urlImagem(elemento) {
    const caixa = elemento.getBoundingClientRect();
    if (Math.min(caixa.width, caixa.height) < 35) return '';
    if (elemento instanceof HTMLImageElement) return elemento.currentSrc || elemento.src;
    const fundo = getComputedStyle(elemento).backgroundImage;
    return /^url\(["']?(.*?)["']?\)$/.exec(fundo)?.[1] ?? '';
  }

  function urlPermitida(endereco) {
    try {
      const url = new URL(endereco);
      return ['https:', 'blob:'].includes(url.protocol)
        && url.origin === location.origin && !url.pathname.startsWith('/emoji/');
    } catch {
      return false;
    }
  }

  function tipoPelosBytes(dados) {
    const comecaCom = (...prefixo) => prefixo.every((byte, indice) => dados[indice] === byte);
    const texto = (inicio, fim) => String.fromCharCode(...dados.subarray(inicio, fim));
    if (comecaCom(0xff, 0xd8, 0xff)) return 'jpg';
    if (comecaCom(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'png';
    if (texto(0, 4) === 'RIFF' && texto(8, 12) === 'WEBP') return 'webp';
    if (texto(4, 12) === 'ftypavif' || texto(4, 12) === 'ftypavis') return 'avif';
    if (['GIF87a', 'GIF89a'].includes(texto(0, 6))) return 'gif';
    if (texto(0, 2) === 'BM') return 'bmp';
    return '';
  }

  function converterImagem(bytes, mime) {
    const dados = new Uint8Array(bytes);
    const extensao = tipoPelosBytes(dados) || tipos.get(mime.toLowerCase().split(';')[0]);
    if (!extensao || !dados.length) throw new Error('Formato de imagem não reconhecido.');
    return { extensao, dados };
  }

  const leiturasDaPagina = new Map();
  window.addEventListener('message', (evento) => {
    if (evento.source !== window || evento.origin !== location.origin
      || evento.data?.canal !== 'cardapio-web:foto-resposta') return;
    leiturasDaPagina.get(evento.data.id)?.(evento.data);
  });

  function lerFotoDaPagina(url) {
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        leiturasDaPagina.delete(id);
        reject(new Error('O WhatsApp não retornou a imagem da ficha dentro do prazo.'));
      }, 16000);
      leiturasDaPagina.set(id, (resposta) => {
        clearTimeout(timer);
        leiturasDaPagina.delete(id);
        try {
          if (resposta.erro) throw new Error(resposta.erro);
          resolve(converterImagem(resposta.bytes, resposta.mime));
        } catch (erro) {
          reject(erro);
        }
      });
      window.postMessage({ canal: 'cardapio-web:foto-pedido', id, url }, location.origin);
    });
  }

  async function baixarImagem(url) {
    try {
      const resposta = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: 'error' });
      if (!resposta.ok) throw new Error('Imagem indisponível.');
      const imagem = await resposta.blob();
      return converterImagem(await imagem.arrayBuffer(), imagem.type);
    } catch (erro) {
      if (!url.startsWith('blob:')) throw erro;
      return lerFotoDaPagina(url);
    }
  }

  function encontrarRolagem(painel, primeiroCartao) {
    for (let elemento = primeiroCartao?.parentElement; elemento; elemento = elemento.parentElement) {
      if (/^(auto|scroll)$/.test(getComputedStyle(elemento).overflowY)) return elemento;
      if (elemento === painel) break;
    }
    return null;
  }

  async function coletar(painel, atualizar) {
    const itens = new Map();
    const rolavel = encontrarRolagem(painel, cartoes(painel)[0]?.cartao);
    const posicaoInicial = rolavel?.scrollTop ?? 0;
    let fimConfirmado = !rolavel;

    async function lerQuadro() {
      if (painelCatalogo() !== painel) throw new Error('O catálogo foi fechado durante a exportação.');
      const fila = [];
      const nomesNoQuadro = new Map();
      for (const { nome, cartao, categoria } of cartoes(painel)) {
        const extraido = detalhes(nome, cartao);
        const id = cartao.getAttribute('data-id');
        const rotuloItem = JSON.stringify([categoria, nome.normalize('NFC')]);
        const ocorrencia = (nomesNoQuadro.get(rotuloItem) ?? 0) + 1;
        nomesNoQuadro.set(rotuloItem, ocorrencia);
        const chave = JSON.stringify([rotuloItem, id || ocorrencia]);
        const item = itens.get(chave) ?? {
          ...extraido, categoria, chaveCatalogo: chave, urls: new Map(), imagens: new Map(), falhas: new Map()
        };
        if (extraido.prioridadePreco > item.prioridadePreco
          || (extraido.prioridadePreco === item.prioridadePreco && extraido.tamanhoFonte > item.tamanhoFonte)) {
          Object.assign(item, extraido);
        }
        itens.set(chave, item);

        const urls = [...new Set([...cartao.querySelectorAll(seletorImagem)].map(urlImagem))];
        for (const url of urls.filter(urlPermitida)) {
          const tentativa = item.urls.get(url) ?? { ordem: item.urls.size, total: 0 };
          if (tentativa.sucesso || tentativa.total >= 2) continue;
          tentativa.total++;
          item.urls.set(url, tentativa);
          fila.push(async () => {
            try {
              const imagem = await baixarImagem(url);
              const assinatura = new Uint8Array(await crypto.subtle.digest('SHA-256', imagem.dados)).join(',');
              const anterior = item.imagens.get(assinatura);
              if (!anterior || anterior.ordem > tentativa.ordem) {
                item.imagens.set(assinatura, { ...imagem, ordem: tentativa.ordem });
              }
              tentativa.sucesso = true;
              item.falhas.delete(url);
            } catch (erro) {
              item.falhas.set(url, erro.message);
            }
          });
        }
      }
      for (let indice = 0; indice < fila.length; indice += 6) {
        await Promise.all(fila.slice(indice, indice + 6).map((baixar) => baixar()));
      }
      const totalImagens = [...itens.values()].reduce((total, item) => total + item.imagens.size, 0);
      atualizar(itens.size + ' fichas lidas, ' + totalImagens + ' imagens coletadas…');
    }

    try {
      if (rolavel) rolavel.scrollTop = 0;
      let rodadasNoFim = 0;
      for (let rodada = 0; rodada < 180; rodada++) {
        await esperar(rodada === 0 ? 350 : 550);
        const anteriores = itens.size;
        await lerQuadro();
        if (!rolavel) break;
        const noFim = rolavel.scrollTop + rolavel.clientHeight >= rolavel.scrollHeight - 4;
        rodadasNoFim = noFim && itens.size === anteriores ? rodadasNoFim + 1 : 0;
        if (rodadasNoFim >= 4) {
          fimConfirmado = true;
          break;
        }
        if (!noFim) rolavel.scrollTop += Math.max(100, rolavel.clientHeight * 0.72);
      }
    } finally {
      if (rolavel?.isConnected) rolavel.scrollTop = posicaoInicial;
    }

    const fichas = [...itens.values()];
    const produtos = fichas.filter((item) => !item.aviso);
    if (!produtos.length) throw new Error('Nenhum produto foi identificado no catálogo aberto.');
    return { fichas, produtos, fimConfirmado };
  }

  const rotuloCombo = 'combo\\s+(?:de\\s+)?(\\d+)(?:\\s*(?:unidades?|marmitas?))?';
  const ofertaCombo = '\\b' + rotuloCombo + '\\s*:\\s*R\\$\\s*((?:\\d{1,3}(?:\\.\\d{3})+|\\d+),\\d{2})'
    + '(?![\\d.,]\\d|\\d|\\s+(?:cada|por|a partir)\\b|\\s*/)';
  const nomeCombo = new RegExp('^' + rotuloCombo + '$', 'i');

  function combosAnunciados(fichas, produtos) {
    const ofertas = new Map();
    for (const capa of fichas.filter((ficha) => ficha.aviso)) {
      for (const [, quantidade, valor] of capa.descricao.matchAll(new RegExp(ofertaCombo, 'gi'))) {
        const nome = 'Combo ' + quantidade;
        const preco = valor.replaceAll('.', '');
        const anterior = ofertas.get(nome);
        const jaCadastrado = produtos.some((produto) =>
          new RegExp('^combo\\s+(?:de\\s+)?' + quantidade + '\\b', 'i').test(produto.nome));
        if (jaCadastrado) continue;
        if (!anterior) ofertas.set(nome, { nome, preco });
        else if (anterior.preco !== preco) anterior.conflito = true;
      }
    }
    return [...ofertas.values()].filter((combo) => !combo.conflito);
  }

  function precosDeCombosExportados(produtos) {
    const porQuantidade = new Map();
    for (const produto of produtos) {
      const quantidade = produto.nome.match(nomeCombo)?.[1];
      if (!quantidade) continue;
      if (!porQuantidade.has(quantidade)) porQuantidade.set(quantidade, produto.preco);
      else if (porQuantidade.get(quantidade) !== produto.preco) porQuantidade.set(quantidade, '');
    }
    return porQuantidade;
  }

  function limparOfertasDeCombo(descricao, precos) {
    const corresponde = (quantidade, valor) => precos.get(quantidade) === valor.replaceAll('.', '');
    const bloco = new RegExp('\\b(?:preços especiais|nossos preços)\\s*:?\\s*'
      + '(' + ofertaCombo + '(?:[\\s;•|]+' + ofertaCombo + ')*)', 'gi');
    // O cabeçalho de uma oferta só é descartado quando todas as ofertas desse bloco foram exportadas.
    const semBlocos = descricao.replace(bloco, (...partes) => {
      const [trecho, ofertas] = partes;
      const inicio = partes.at(-2);
      const restantes = ofertas.replace(new RegExp(ofertaCombo, 'gi'), (original, quantidade, valor) =>
        corresponde(quantidade, valor) ? '' : original);
      const outroCombo = /^\s*[;•|]?\s*combo\s+\d/i.test(descricao.slice(inicio + trecho.length));
      if (!/[\p{L}\d]/u.test(restantes) && !outroCombo) return '';
      return trecho.slice(0, trecho.length - ofertas.length)
        + restantes.replace(/^[\s;•|]+|[\s;•|]+$/g, '');
    });
    const isolada = new RegExp('(^|[;•|]\\s*|[.!?]\\s+)(' + ofertaCombo + ')(?=\\s*(?:$|[;•|.!?]))', 'gi');
    const limpo = semBlocos.replace(isolada, (trecho, antes, original, quantidade, valor) =>
      corresponde(quantidade, valor) ? antes.replace(/[;•|]\s*$/, '') : trecho);
    if (limpo === descricao) return descricao;
    return limpar(limpo).replace(/^[•;|.]+\s*/, '')
      .replace(/([.!?])\s*[•;|.]+\s*/g, '$1 ')
      .replace(/(^|\s)[•;|](?=\s*[•;|.]|\s*$)/g, '$1').trim();
  }

  function temValorParaRevisar(descricao) {
    return /(?:R\$\s*|\bBRL\s+)\d|\b(?:valor|preço)\s*[:=]\s*\d|\b(?:tamanhos?|adicionais|extras)\s*:[^.!?]*\d+,\d{2}\b/i.test(descricao);
  }

  function linhaTsv(tipo, nome, descricao = '', preco = '', promocional = '', grupo, imagem = '') {
    const campos = Array.from({ length: modeloCardapioWeb.trimEnd().split('\t').length }, () => '');
    campos[0] = tipo;
    campos[1] = limpar(nome);
    campos[2] = limpar(descricao);
    campos[3] = preco;
    campos[5] = promocional;
    campos[6] = imagem;
    if (grupo) {
      campos[9] = grupo.tipo;
      campos[10] = grupo.min;
      campos[11] = grupo.max;
      campos[12] = grupo.calculo;
    }
    return campos.join('\t') + '\n';
  }

  function construirArquivos({ fichas, produtos }) {
    const categorias = new Map();
    for (const produto of produtos) {
      if (!categorias.has(produto.categoria)) categorias.set(produto.categoria, []);
      categorias.get(produto.categoria).push(produto);
    }

    const combos = combosAnunciados(fichas, produtos);
    if (combos.length) categorias.set('Combos', [...categorias.get('Combos') ?? [], ...combos]);
    const precosCombos = precosDeCombosExportados([...produtos, ...combos]);
    const linhas = [modeloCardapioWeb];
    const imagens = [];
    const revisar = new Set();
    let numero = 0;
    function incluirFotos(item, nome) {
      const fotos = fotosDoItem(item);
      for (const [indice, foto] of fotos.entries()) {
        const sufixo = indice === 0 ? '' : ' (' + (indice + 1) + ')';
        imagens.push([nome + sufixo + '.' + foto.extensao, foto.dados]);
      }
    }

    for (const [categoria, itens] of categorias) {
      linhas.push(linhaTsv('Categoria', categoria));
      for (const produto of itens) {
        const descricao = limparOfertasDeCombo(produto.descricao ?? '', precosCombos);
        if (produto.revisarPreco || temValorParaRevisar(descricao)) revisar.add(produto.nome);
        linhas.push(linhaTsv(
          'Produto', produto.nome, descricao, produto.preco, produto.promocional, undefined, produto.urlCloudinary
        ));
        for (const grupo of produto.complementos ?? []) {
          if (temValorParaRevisar(grupo.descricao ?? '')) revisar.add(produto.nome);
          linhas.push(linhaTsv('Complemento', grupo.nome, grupo.descricao, '', '', grupo));
          for (const opcao of grupo.opcoes) linhas.push(linhaTsv('Opcao', opcao.nome, '', opcao.preco));
        }
        const prefixo = String(++numero).padStart(3, '0') + ' - ';
        incluirFotos(produto, prefixo + nomeArquivo(produto.nome));
      }
    }
    for (const [indice, aviso] of fichas.filter((item) => item.aviso).entries()) {
      incluirFotos(aviso, 'Capa do catálogo' + (indice ? ' ' + (indice + 1) : ''));
    }
    return { tsv: new Blob(linhas, { type: 'text/tab-separated-values;charset=utf-8' }), imagens, combos: combos.length, revisar: [...revisar] };
  }

  let tarefa;

  function liberarArquivos(arquivos) {
    for (const arquivo of Object.values(arquivos ?? {})) URL.revokeObjectURL(arquivo.url);
  }

  function prepararArquivo(blob, nome) {
    return { url: URL.createObjectURL(blob), nome };
  }

  function acionarDownload(arquivo) {
    const link = document.createElement('a');
    link.href = arquivo.url;
    link.download = arquivo.nome;
    link.hidden = true;
    document.body.append(link);
    try {
      link.click();
    } finally {
      link.remove();
    }
  }

  function estadoAtual() {
    const painel = painelCatalogo();
    if (tarefa?.fase === 'executando' || (painel && tarefa?.painel === painel)) {
      return { fase: tarefa.fase, mensagem: tarefa.mensagem };
    }
    if (tarefa) {
      liberarArquivos(tarefa.arquivos);
      tarefa = undefined;
    }
    return painel ? { fase: 'pronto' } : { fase: 'sem-catalogo' };
  }

  async function exportar(painel, nomeCliente) {
    liberarArquivos(tarefa?.arquivos);
    const atual = { painel, fase: 'executando', mensagem: 'Lendo catálogo e imagens…' };
    tarefa = atual;
    try {
      const atualizar = (texto) => { atual.mensagem = texto; };
      const coleta = await coletar(painel, atualizar);
      const publicacao = nomeCliente ? await publicarFotosCloudinary(coleta.produtos, nomeCliente, atualizar) : null;
      const { tsv, imagens, combos, revisar } = construirArquivos(coleta);
      const zip = criarZipCatalogo(imagens);
      const nomeSaida = nomeCliente ? (slugCloudinary(nomeCliente, 65) || 'cliente') + '-' : '';
      const base = 'catalogo-whatsapp-' + nomeSaida + new Date().toISOString().slice(0, 10);
      atual.arquivos = {};
      atual.arquivos.tsv = prepararArquivo(tsv, base + '.tsv');
      atual.arquivos.zip = prepararArquivo(zip, base + '-fotos.zip');
      const semFoto = coleta.produtos.filter((produto) => !produto.imagens.size);
      const falhas = coleta.fichas.filter((ficha) => ficha.falhas.size);
      atual.mensagem = coleta.produtos.length + ' produtos' + (combos ? ' e ' + combos + ' combos anunciados' : '')
        + ' no TSV. ' + imagens.length + ' fotos no ZIP.'
        + (semFoto.length ? ' Sem foto exportada: ' + semFoto.map(p => p.nome).join(', ') + '.' : '')
        + (falhas.length ? ' Falha ao ler imagens de: ' + falhas.map(p => p.nome).join(', ') + '.' : '')
        + (publicacao ? ' Cloudinary: ' + publicacao.enviadas + ' fotos enviadas e '
          + coleta.produtos.filter((produto) => produto.urlCloudinary).length + ' links no TSV.' : '')
        + (publicacao?.falhas.length ? ' Falhas de envio: ' + publicacao.falhas.map(
          ({ produto, indice, motivo }) => produto + ' (foto ' + indice + ': ' + motivo + ')'
        ).join(', ') + '.' : '')
        + (revisar.length ? ' Revisar preço: ' + revisar.join(', ') + '.' : '')
        + (coleta.fimConfirmado ? '' : ' O fim da lista não foi confirmado.');
      atual.fase = 'concluido';
    } catch (erro) {
      liberarArquivos(atual.arquivos);
      atual.arquivos = undefined;
      atual.fase = 'erro';
      atual.mensagem = erro.message || 'A extração foi interrompida.';
      return;
    }
    // Se o Chrome bloquear um download automático, o painel mantém opções de download individual.
    for (const arquivo of Object.values(atual.arquivos)) {
      try { acionarDownload(arquivo); } catch { /* Os arquivos continuam disponíveis no painel. */ }
    }
  }

  chrome.runtime.onMessage.addListener((pedido, origem, responder) => {
    if (origem.id !== chrome.runtime.id || pedido?.origem !== 'painel-capybara') return;
    const estado = estadoAtual();
    switch (pedido.acao) {
      case 'exportar':
        if (estado.fase !== 'executando') {
          const painel = painelCatalogo();
          const nomeCliente = limpar(pedido.nomeCliente).slice(0, 90);
          if (painel) void exportar(painel, nomeCliente);
        }
        break;
      case 'baixar':
        if (estado.fase === 'concluido' && ['tsv', 'zip'].includes(pedido.formato)) {
          try {
            acionarDownload(tarefa.arquivos[pedido.formato]);
          } catch {
            responder({ ...estado, mensagemLocal: 'O Chrome não iniciou o download. Tente novamente.' });
            return;
          }
        }
        break;
      case 'consultar':
        break;
      default:
        return;
    }
    responder(estadoAtual());
  });
})();
