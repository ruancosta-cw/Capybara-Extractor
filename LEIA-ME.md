# Capybara WPP Extractor

ID da extensão em instalações descompactadas: `cccibciebmoiiepalnnhfhiegjjkhapb`.

**Atualização de uma instalação Capybara existente:** copie os arquivos deste pacote sobre os da pasta já carregada e clique em **Recarregar** no cartão da extensão em `chrome://extensions`. Atualize a aba do WhatsApp Web.

1. Extraia o ZIP. Em `chrome://extensions`, ative **Modo do desenvolvedor**, clique em **Carregar sem compactação** e escolha a pasta `capybara-wpp-extractor` que contém `manifest.json`.
2. Se você usava a versão anterior, desative-a no Chrome para retirar o widget antigo. Recarregue o WhatsApp Web.
3. No menu de extensões do Chrome, fixe **Capybara WPP Extractor** para acessar seu painel pela barra de ferramentas.
4. Abra o catálogo do cliente. Clique no ícone da extensão e depois em **Exportar TSV e ZIP local**. Você pode fechar o painel durante a extração e reabri-lo na mesma aba para consultar o resultado. Mantenha a aba do catálogo aberta.
5. A extensão oferece o TSV e o ZIP em downloads separados. Se algum download automático for bloqueado, use **Baixar TSV** ou **Baixar ZIP de fotos** no painel.

O TSV mantém as 14 colunas do modelo Cardápio Web. A exportação local deixa a coluna `IMAGEM` vazia. O ZIP contém as fotos com os nomes dos produtos. Fotos extras do mesmo produto recebem sufixos como `(2)`. A extensão usa os dados expostos no catálogo aberto e sinaliza fotos que não conseguiu obter. A leitura do catálogo e a preparação dos arquivos acontecem na extensão.

## Preços

A extração separa um preço principal de uma promoção explícita. Preços do produto e promoções só saem da descrição quando gravados nas colunas correspondentes. Uma oferta de combo só é retirada se o mesmo combo, com o mesmo valor, estiver no TSV. Preços de tamanhos sem campo correspondente e outros valores sem associação clara ficam na descrição e aparecem no aviso **Revisar preço**. Pesos, volumes, quantidades e condições de venda são preservados. Se não houver preço principal confirmado, a coluna `VALOR` fica vazia e o painel indica o item para revisão. O valor `0,00` só é escrito quando o zero aparece como preço identificado no catálogo.

## Adicionais e complementos

Cada grupo de adicionais reconhecido fica em uma linha `Complemento` logo abaixo do produto. Cada adicional fica em uma linha `Opcao`, com seu próprio `VALOR`. Uma opção sem preço declarado fica com o valor em branco. O cálculo padrão é **Soma**, com seleção sem repetição, exceto quando o catálogo explicita outra quantidade ou repetição. Trechos que não puderem ser interpretados com segurança ficam na descrição.

A chave pública do manifesto fixa o ID nesta instalação descompactada. Uma publicação futura na Chrome Web Store pode receber outro ID.

## Exportação com Cloudinary

A extensão já vem com o Cloud Name `obhjomzq` e o preset unsigned `ml_default` configurados. Abra o catálogo, informe o nome do cliente e clique em **Exportar com Cloudinary**. Mantenha a aba aberta durante o envio.

O modo padrão é **Dynamic folders**. Se a conta usa o modo legado, abra **Modo de pastas do Cloudinary**, selecione **Fixed folders (legado)** e salve.

O administrador da conta pode conferir, em **Settings → Upload → Upload presets**, se `ml_default` está como **Unsigned** e se **Disallow public ID** está desativado. Para manter uma subpasta por cliente, deixe vazios os campos do preset que fixam pasta ou prefixo de ID. Use entrega pública do tipo **Upload**.

A pasta será `img_cardapioweb_wpp/<cliente>`. O nome inclui o produto e um identificador para manter separados os itens com o mesmo nome. O TSV preenche `IMAGEM` com a primeira foto enviada com sucesso de cada produto. As fotos extras também sobem e ficam no ZIP local com as demais fotos coletadas. A capa fica no ZIP. JPG e PNG são enviados no formato original. Os demais formatos reconhecidos são convertidos para JPG para upload.

Distribua este pacote apenas à equipe, pois o preset unsigned está incluído. Quem souber o nome do preset unsigned e da conta pode enviar arquivos por ele. A extensão usa apenas Cloud Name e Upload Preset.
