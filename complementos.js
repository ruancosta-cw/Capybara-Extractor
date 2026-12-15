'use strict';

const lerComplementosCardapio = (() => {
  const rotuloGrupo = /^(adiciona(?:l|is)|complementos?|extras?)(?:\s*\(([^)]+)\))?\s*(?::\s*(.*))?$/i;
  const rotuloIndividual = /^(?:adicional|extra)\s+(?:de\s+)?(.+)$/i;
  const outraSecao = /^(?:descrição|ingredientes|observaç(?:ão|ões)|preços?|valores?|combos?|tamanhos?|promoção|sabores?|acompanhamentos?|entrega|pedidos?|taxa|escolha|adicione|consulte|válid[oa])\b/i;
  const precoOpcao = /^(.+?)(?:\s*[:–—+-]\s*|\s+(?=R\$))(?:\+\s*)?(R\$\s*)?((?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2}|\.\d{2})?)$/i;
  const gratis = /^(.+?)(?:\s*[:–—-]\s*|\s+\(\s*|\s+)(?:grátis|gratis|sem custo|sem acréscimo)\)?$/i;

  function lerOpcao(texto) {
    const valor = texto.replace(/^\s*[-–—*]+\s*/, '').trim()
      .replace(/\s+\(\s*(\+?\s*R\$\s*[\d.,]+)\s*\)$/i, ' $1');
    const semCusto = valor.match(gratis);
    const preco = valor.match(precoOpcao);
    const nome = (semCusto?.[1] ?? preco?.[1] ?? valor).trim();
    if (!nome || nome.length > 72 || !/\p{L}/u.test(nome)
      || /[!?:;]|R\$|\d[,\.]\d|\b(?:a partir|acompanha|por apenas)\b/i.test(nome)
      || outraSecao.test(nome) || /[.]$/.test(nome)
      || (preco && !preco[2] && !/[,.]/.test(preco[3]) && !/\+\s*\d+$/.test(valor))) return null;

    const original = preco?.[3] ?? '';
    const normalizado = original.includes(',') ? original.replaceAll('.', '')
      : original.replace(/\.([0-9]{2})$/, ',$1').replaceAll('.', '');
    const [inteiro, decimal = ''] = normalizado.split(',');
    return {
      nome,
      preco: semCusto ? '0,00' : original ? inteiro + ',' + decimal.padEnd(2, '0') : ''
    };
  }

  function opcoes(texto) {
    const partes = texto.split(/\s*;\s*|,\s+(?=\p{L}|\d+\s)/u);
    const convertidas = partes.map(lerOpcao);
    return convertidas.every(Boolean) ? convertidas : [];
  }

  function regraDeEscolha(texto) {
    const intervalo = texto.match(/\b(?:de\s+)?(\d+)\s+a\s+(\d+)\b/i);
    const ate = texto.match(/\baté\s+(\d+)\b/i);
    const exata = texto.match(/\b(?:escolha|selecion[ea])\s+(?:exatamente\s+|apenas\s+)?(\d+|uma?)\b/i);
    const minimo = texto.match(/\bmínimo(?: de)?\s+(\d+)\b/i);
    const maximo = texto.match(/\bmáximo(?: de)?\s+(\d+)\b/i);
    const fixa = exata?.[1].replace(/^uma?$/i, '1');
    const min = intervalo?.[1] ?? fixa ?? minimo?.[1] ?? (ate ? '0' : '');
    const max = intervalo?.[2] ?? fixa ?? ate?.[1] ?? maximo?.[1] ?? '';
    return {
      tipo: max === '1' ? 'Apenas uma opcao' : /\bcom repetição\b/i.test(texto)
        ? 'Mais de uma opcao com repeticao' : 'Mais de uma opcao sem repeticao',
      min,
      max,
      calculo: 'Soma'
    };
  }

  return function analisar(partes) {
    const grupos = [];
    const descricao = [];
    let ativo;
    let individuais;

    for (const parte of partes) {
      const texto = parte.replace(/\*+/g, '').trim();
      const grupo = texto.match(rotuloGrupo);
      const individual = texto.match(rotuloIndividual);
      if (grupo) {
        ativo = { nome: grupo[1], fonte: parte, descricao: grupo[2] ?? '', ...regraDeEscolha(grupo[2] ?? ''), opcoes: [] };
        grupos.push(ativo);
        if (!grupo[3]) continue;
        const limite = regraDeEscolha(grupo[3]);
        if (/^(?:escolha|selecione|de|até|mínimo|máximo)\b/i.test(grupo[3]) && (limite.min || limite.max)) {
          Object.assign(ativo, limite);
        } else {
          const lista = opcoes(grupo[3]);
          if (lista.length) ativo.opcoes.push(...lista);
          else descricao.push(parte);
        }
      } else if (individual) {
        const opcao = lerOpcao(individual[1]);
        if (!opcao) {
          ativo = undefined;
          descricao.push(parte);
          continue;
        }
        if (!ativo) {
          individuais ??= { nome: 'Adicionais', ...regraDeEscolha(''), opcoes: [] };
          if (!grupos.includes(individuais)) grupos.push(individuais);
        }
        (ativo ?? individuais).opcoes.push(opcao);
      } else if (ativo && /^(?:(?:escolha|selecione|de|até|mínimo|máximo)\s+(?:até\s+|de\s+|exatamente\s+|apenas\s+)?(?:\d|uma?\b)|com repetição$)/i.test(texto)) {
        const regra = regraDeEscolha(texto);
        const min = regra.min || ativo.min;
        const max = regra.max || ativo.max;
        const tipo = max === '1' ? 'Apenas uma opcao' : regra.tipo === 'Mais de uma opcao com repeticao' ? regra.tipo : ativo.tipo;
        Object.assign(ativo, { min, max, tipo });
      } else if (ativo && !outraSecao.test(texto)) {
        const lista = opcoes(texto);
        if (lista.length) ativo.opcoes.push(...lista);
        else {
          ativo = undefined;
          descricao.push(parte);
        }
      } else {
        ativo = undefined;
        descricao.push(parte);
      }
    }

    const complementos = grupos.flatMap((grupo) => {
      if (!grupo.opcoes.length) {
        if (grupo.fonte && !descricao.includes(grupo.fonte)) descricao.push(grupo.fonte);
        return [];
      }
      const porNome = new Map();
      for (const opcao of grupo.opcoes) {
        const chave = opcao.nome.toLocaleLowerCase('pt-BR');
        const existente = porNome.get(chave);
        if (!existente || (!existente.preco && opcao.preco)) porNome.set(chave, opcao);
        else if (opcao.preco && existente.preco !== opcao.preco) {
          existente.conflito = true;
          descricao.push(grupo.nome + ' — ' + existente.nome + ': R$ ' + existente.preco + ' / R$ ' + opcao.preco);
        }
      }
      const unicas = [...porNome.values()].filter((opcao) => !opcao.conflito);
      return unicas.length ? [{ ...grupo, opcoes: unicas }] : [];
    });

    return { descricao: descricao.join(' '), complementos };
  };
})();
