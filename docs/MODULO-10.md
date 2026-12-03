# Módulo 10: Perigos alimentares

Analogia: uma **biblioteca de 21 fichas** (mofo, salmonela, mercúrio no peixe, temperaturas seguras...). À entrada há uma pesquisa e quatro ferramentas; cada ficha explica o que é, onde aparece, quem tem mais risco e como evitar. Os módulos do Prato e do Supermercado têm uma "campainha" que abre a ficha certa.

Veio do site do Carlos (`perigos-alimentares.pages.dev`), lido por inteiro e passado para o design da Nutaveo (Folha, Rebento e Creme, Nunito e Inter, ícones Lucide, sem emojis).

## O que ficou feito

- **21 fichas nos 5 idiomas** (pt-PT, pt-BR, es-ES, en-GB, en-US), escritas para cada país: nos EUA as temperaturas vêm em °F com °C ao lado e as medidas em polegadas. Cada ficha tem: o que é, onde se encontra, risco (1 a 5) e solidez da evidência (1 a 5), quadros próprios (ex.: "que peixes têm mais mercúrio"), quem tem mais risco, como evitar, mitos e verdades, perguntas frequentes e uma nota sobre a ciência.
- **Pesquisa e filtro** por tipo (biológicos, químicos, guias).
- **4 ferramentas**:
  - **Posso comer isto?**: 8 perguntas, uma de cada vez. Resultado: "melhor deitar fora", "atenção" ou "aparentemente seguro" (mais os conselhos das respostas "sim"). Regra: um "sim" muito grave, ou dois graves, é "deitar fora"; um grave, ou dois "sim" quaisquer, é "atenção".
  - **Para quem é a comida?**: grávidas, crianças, idosos e imunodeprimidos. Mostra os alertas que mais importam, com ligação à ficha.
  - **Mitos e verdades**: todos os mitos das fichas num só sítio.
  - **Alertas oficiais e emergência**: ligação à entidade do país (ASAE, AESAN, Anvisa, FSA, FDA) e o contacto de intoxicações e emergência.
- **Ligação ao Prato (Módulo 3)**: debaixo do resultado aparece "Perigos relacionados" com até 4 fichas, escolhidas pelas marcas dos alimentos (carne, peixe, fritos, fruta, charcutaria...).
- **Ligação ao Supermercado (Módulo 4)**: o mesmo, para produtos. As fichas vêm dos aditivos (E249 a E252 abrem os nitritos), da validade (quando o produto tem data) e de palavras no nome do produto (no idioma da pessoa, palavras inteiras: "ham" não apanha "chamomile").
- **No sentido contrário**: na ficha dos nitritos, cada código E abre o aditivo (Módulo 11); na ficha de um aditivo, "Ver a ficha de perigos".
- **A leitura não se perde**: ao abrir uma ficha a partir de um prato ou produto, o resultado fica escondido por baixo e volta intacto no "Voltar".
- 17 testes novos (91 no total, contando os do Módulo 11).

## Privacidade (RGPD)

A escolha "grávida, imunodeprimido..." é **dado de saúde**. Fica **só na memória do ecrã**: não vai para a API, não fica no telemóvel e desaparece ao sair. Um teste confirma que a API não tem nenhuma rota para isso. Não há mudanças na base de dados nem na API.

## O que mudei no conteúdo do site original

- Tirei limites de quantidade tipo "60 g por semana" (regra da Nutaveo: nunca doses; ficou "come pouca carne processada, a OMS aconselha limitar").
- Corrigi a data da classificação da acrilamida pela IARC (o site dizia 2017) e deixei a da carne processada (2015).
- Tirei menções a "Portugal/ASAE" dentro das fichas (ficam genéricas; a entidade certa aparece na ferramenta de alertas por país).
- A ligação do perfil "grávidas" ao toxoplasma estava partida; passou para a ficha dos parasitas.
- **Não importei** a lista de "retiradas recentes" do site: eram exemplos inventados. Fica a ligação ao site oficial de cada país, porque os alertas mudam todos os dias e a Nutaveo não os copia.
- **EUA**: congelar peixe para sushi segue a orientação da FDA (-4°F / -20°C durante 7 dias, ou -31°F / -35°C durante 15 horas). Na Europa é -20°C durante 24 horas. Por isso o texto em en-US difere dos outros.

## O que o Carlos tem de fazer

1. **Confirmar os contactos e ligações oficiais** (estão em `packages/domain/src/hazards.ts`, `officialAlerts`): ASAE, AESAN, Anvisa, FSA e FDA (endereços); CIAV 800 250 250 (PT), Instituto Nacional de Toxicología 91 562 04 20 (ES), Disque-Intoxicação 0800 722 6001 e SAMU 192 (BR), NHS 111 e 999 (UK), Poison Help 1-800-222-1222 e 911 (US). Escrevi-os de memória: confirmar um a um antes de publicar.
2. **Revisão por um profissional de saúde** das fichas (sobretudo grávidas, bebés e imunodeprimidos) antes do lançamento. As versões es-ES, pt-BR, en-GB e en-US são traduções minhas do texto do Carlos; vale uma leitura de um nativo.
3. **Política de Privacidade**: não é preciso mudar nada (nenhum dado novo é recolhido).
4. Quando a app estiver publicada, o site `perigos-alimentares.pages.dev` pode ser desligado. O conteúdo fica no repositório (`packages/i18n/src/content/hazards/`).

## Onde está cada coisa

| O quê | Onde |
| --- | --- |
| Texto das fichas por idioma | `packages/i18n/src/content/hazards/<idioma>.json` (carregado só do idioma da pessoa) |
| Tipos e carregamento | `packages/i18n/src/hazards.ts` |
| Regras de ligação (marcas, aditivos, lista de verificação, alertas oficiais) | `packages/domain/src/hazards.ts` |
| Textos da interface | `hazards.*` nos 5 ficheiros de `packages/i18n/src/locales` |
| Ecrã | `apps/app/src/screens/Hazards.tsx`, `apps/app/src/hazards/` |
| Testes | `apps/api/test/hazards.test.ts` |

Mudar o risco de uma ficha ou um texto: editar os 5 JSON (os campos que não dependem do idioma têm de ficar iguais; um teste avisa se não ficarem).

## Custos
Zero: não usa IA nem API. Cada idioma são ~50 KB que só se descarregam quando a pessoa abre o módulo.

## Fica para depois
- Ligar a lista de palavras do nome do produto a mais sinónimos (hoje é aproximada).
- Alertas de retirada de produtos em tempo real (exige uma fonte oficial com API em cada país).
- Aviso personalizado nos pratos para quem escolheu um perfil de risco (exigiria guardar um dado de saúde: decisão do Carlos e consentimento próprio).
