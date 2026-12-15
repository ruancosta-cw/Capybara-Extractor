'use strict';

const estados = {
  pronto: ['Catálogo detectado', 'Exporte o TSV da Cardápio Web e o ZIP com as fotos.'],
  'sem-catalogo': ['Catálogo fechado', 'Abra o catálogo do cliente no WhatsApp Web.'],
  'sem-whatsapp': ['WhatsApp Web não detectado', 'Abra o WhatsApp Web ou recarregue a aba se você acabou de instalar a extensão.'],
  executando: ['Extraindo catálogo', 'Mantenha o catálogo aberto durante a leitura.'],
  concluido: ['Arquivos prontos', ''],
  erro: ['Não foi possível exportar', 'Volte ao catálogo e tente novamente.']
};
const situacao = document.querySelector('#situacao');
const titulo = document.querySelector('#titulo-status');
const descricao = document.querySelector('#descricao-status');
const iniciar = document.querySelector('#exportar');
const arquivos = document.querySelector('#arquivos');
const aviso = document.querySelector('#aviso');
const exportarImagem = document.querySelector('#exportar-cloudinary');
const nomeCliente = document.querySelector('#cliente-cloudinary');
const cloudPastas = document.querySelector('#cloud-pastas');
const statusCloudinary = document.querySelector('#status-cloudinary');
let conectado = false;
let abaId;
let sequencia = 0;

function atualizarTexto(elemento, texto) {
  if (elemento.textContent !== texto) elemento.textContent = texto;
}

function renderizar(estado) {
  const fase = Object.hasOwn(estados, estado?.fase) ? estado.fase : 'sem-whatsapp';
  const [principal, apoio] = estados[fase];
  situacao.dataset.fase = fase;
  atualizarTexto(titulo, principal);
  atualizarTexto(descricao, estado?.mensagem || apoio);
  iniciar.disabled = ['sem-whatsapp', 'sem-catalogo', 'executando'].includes(fase);
  atualizarBotaoCloudinary();
  arquivos.hidden = fase !== 'concluido';
  if (estado?.mensagemLocal) {
    aviso.textContent = estado.mensagemLocal;
    aviso.hidden = false;
  }
}

async function comunicar(acao, formato, cliente) {
  const pedido = ++sequencia;
  try {
    if (abaId === undefined) {
      const [aba] = await chrome.tabs.query({ active: true, currentWindow: true });
      abaId = aba?.id;
    }
    if (abaId === undefined) throw new Error('Aba indisponível.');
    const resposta = await chrome.tabs.sendMessage(abaId, { origem: 'painel-capybara', acao, formato, nomeCliente: cliente });
    if (pedido === sequencia) renderizar(resposta);
  } catch {
    if (pedido === sequencia) renderizar({ fase: 'sem-whatsapp' });
  }
}

document.querySelector('#fechar').addEventListener('click', () => window.close());
iniciar.addEventListener('click', () => {
  iniciar.disabled = true;
  aviso.hidden = true;
  atualizarBotaoCloudinary();
  void comunicar('exportar');
});
for (const botao of arquivos.querySelectorAll('button[data-formato]')) {
  botao.addEventListener('click', () => {
    aviso.hidden = true;
    void comunicar('baixar', botao.dataset.formato);
  });
}

function atualizarBotaoCloudinary() {
  exportarImagem.disabled = iniciar.disabled || !conectado || !nomeCliente.value.trim();
}

function mostrarStatusCloudinary(texto) {
  statusCloudinary.textContent = texto;
  statusCloudinary.hidden = !texto;
}

async function carregarConfiguracao() {
  const { cloudinary } = await chrome.storage.local.get('cloudinary');
  const config = configuracaoCloudinary(cloudinary);
  cloudPastas.value = config.pastas;
  conectado = true;
  mostrarStatusCloudinary('Conta configurada: ' + config.cloud);
  atualizarBotaoCloudinary();
}

document.querySelector('#configurar-cloudinary').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  try {
    await chrome.storage.local.set({ cloudinary: { pastas: cloudPastas.value } });
    await carregarConfiguracao();
  } catch (erro) {
    mostrarStatusCloudinary(erro.message);
  }
});

nomeCliente.addEventListener('input', atualizarBotaoCloudinary);
exportarImagem.addEventListener('click', () => {
  iniciar.disabled = true;
  atualizarBotaoCloudinary();
  aviso.hidden = true;
  void comunicar('exportar', undefined, nomeCliente.value.trim());
});
void carregarConfiguracao().catch(() => mostrarStatusCloudinary('Não foi possível carregar a configuração.'));

async function acompanhar() {
  await comunicar('consultar');
  setTimeout(acompanhar, 700);
}
void acompanhar();
