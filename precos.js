'use strict';

const lerPrecosCardapio = (() => {
  const numero = '(?:[0-9]{1,3}(?:[. ][0-9]{3})+|[0-9]+)(?:,[0-9]{1,2}|\\.[0-9]{2})?';
  const moeda = 'R\\$\\s*(' + numero + ')';
  const opcional = '(?:R\\$\\s*)?(' + numero + ')';
  const rotuloBase = '(?:preço(?: do produto| unitário| normal| avulso)?|valor(?: do produto| unitário| normal| avulso)?|avuls[ao])';
  const rotuloPromo = '(?:(?:preço |valor )?promocional|promoção)';
  const rotuloSecao = '(?:adiciona(?:l|is)(?: de [^:–—-]+)?|complementos?|extras?|opções|variações|tamanhos|sabores|combos?|acompanhamentos?)';
  const separador = '\\s*(?::|=|[–—-])?\\s*';
  const precoBase = new RegExp('^' + rotuloBase + separador + opcional + '$', 'i');
  const precoPromo = new RegExp('^' + rotuloPromo + separador + opcional + '$', 'i');
  const dePor = new RegExp('^(?:promoção\\s*:\\s*)?de\\s+' + moeda + '\\s*[,;–—-]?\\s*por\\s+' + moeda + '$', 'i');
  const precoSozinho = new RegExp('^' + moeda + '$', 'i');
  const precoComDescricao = new RegExp('^' + moeda + '\\s+[–—-]\\s+(.+)$', 'i');
  const separaRotulo = new RegExp('([.!?]\\s+)(?=(?:' + rotuloBase + '|' + rotuloPromo + '|' + rotuloSecao + ')\\s*[:–—-])', 'gi');
  const secao = new RegExp('^' + rotuloSecao + '(?:\\s*[:–—(\\-]|$)', 'i');
  const precosGerais = /^(?:nossos preços|preços(?: especiais| do produto)?|valores)\s*:?$/i;
  const controles = /^(?:adicionar(?: ao carrinho| item)?|add(?: to cart| \d+ items?)?)$/i;

  function normalizar(valor) {
    const limpo = valor.replaceAll(' ', '');
    const comDecimal = limpo.includes(',') ? limpo.replaceAll('.', '')
      : limpo.replace(/\.([0-9]{2})$/, ',$1').replaceAll('.', '');
    const [inteiro, decimal = ''] = comDecimal.split(',');
    return inteiro.replace(/^0+(?=\d)/, '') + ',' + decimal.padEnd(2, '0');
  }

  function selecionar(candidatos) {
    const valores = new Set(candidatos.map(({ valor }) => normalizar(valor)));
    return { valor: valores.size === 1 ? [...valores][0] : '', conflito: valores.size > 1 };
  }

  return function analisar(nome, texto) {
    const linhas = texto.split(/\r?\n/).map((linha) => linha.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (linhas[0] === nome) linhas.shift();
    const fonte = linhas.filter((linha) => !controles.test(linha)).join('\n');
    const partes = fonte.replace(separaRotulo, '$1\n').split(/[\n•●|]+/).map((parte) => parte.trim()).filter(Boolean);
    const principais = [];
    const isolados = [];
    const promocionais = [];
    let dentroDeOpcoes = false;

    for (const [i, original] of partes.entries()) {
      const parte = original.replace(/^[*•●]+\s*|\s*[*]+$/g, '').trim().replace(/(?<=\d)\.$/, '');
      if (precosGerais.test(parte)) {
        dentroDeOpcoes = false;
        continue;
      }
      if (secao.test(parte)) {
        dentroDeOpcoes = true;
        continue;
      }
      const par = parte.match(dePor);
      const base = parte.match(precoBase);
      const promo = parte.match(precoPromo);
      const simples = parte.match(precoSozinho);
      const junto = parte.match(precoComDescricao);

      if (par && !dentroDeOpcoes) {
        principais.push({ i, valor: par[1] });
        promocionais.push({ i, valor: par[2] });
        dentroDeOpcoes = false;
      } else if (base && (!dentroDeOpcoes || /^(?:(?:preço|valor) do produto|avuls[ao])/i.test(parte))) {
        principais.push({ i, valor: base[1] });
        dentroDeOpcoes = false;
      } else if (promo && !dentroDeOpcoes) {
        promocionais.push({ i, valor: promo[1] });
      } else if (!dentroDeOpcoes && (simples || junto)) {
        isolados.push({ i, valor: (simples || junto)[1], restante: junto?.[2] });
      }
    }

    const origemBase = principais.length ? principais : isolados;
    const base = selecionar(origemBase);
    const promo = selecionar(promocionais);
    const indicesPromocionais = new Set(promocionais.map(({ i }) => i));
    const retirar = new Map();
    for (const candidato of [...origemBase, ...promocionais]) {
      const { i, valor, restante = '' } = candidato;
      const ehBase = origemBase.includes(candidato);
      if (base.conflito || (promo.conflito && indicesPromocionais.has(i))) continue;
      if ((ehBase ? base.valor : promo.valor) === normalizar(valor)) retirar.set(i, restante);
    }
    if (principais.length && base.valor && !promo.conflito) {
      for (const { i, valor, restante = '' } of isolados) {
        if (normalizar(valor) === base.valor || normalizar(valor) === promo.valor) retirar.set(i, restante);
      }
    }

    const partesDescricao = partes.map((parte, i) => retirar.get(i) ?? parte).filter(Boolean);
    return {
      descricao: partesDescricao.join(' '),
      partesDescricao,
      preco: base.valor,
      promocional: base.conflito ? '' : promo.valor,
      revisarPreco: !base.valor || promo.conflito || (principais.length > 0 && isolados.some(
        ({ valor }) => ![base.valor, promo.valor].includes(normalizar(valor))
      )),
      prioridadePreco: principais.length ? 2 : isolados.length ? 1 : 0,
      tamanhoFonte: fonte.length
    };
  };
})();
