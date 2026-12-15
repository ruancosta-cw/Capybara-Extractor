'use strict';

const cloudinaryEquipe = { cloud: 'obhjomzq', preset: 'ml_default', pastas: 'dinamico' };

function configuracaoCloudinary(salva) {
  return {
    ...cloudinaryEquipe,
    pastas: salva?.pastas === 'fixo' ? 'fixo' : cloudinaryEquipe.pastas
  };
}
