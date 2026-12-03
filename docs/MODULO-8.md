# Módulo 8: Saber de diabetes

Analogia: o **folheto da consulta de enfermagem, mas no bolso**. À frente há uma página vermelha (sinais de alerta); depois três gavetas de lições curtas (perceber a diabetes, comer com diabetes, dia a dia); no fim, mitos e verdades, glossário e atalhos para o resto da app.

O Carlos não tinha exemplo feito: os textos foram escritos de raiz a partir de fontes oficiais (OMS, IDF, ADA, CDC, NHS, SNS 24/DGS, Ministerio de Sanidad, Ministério da Saúde).

## O que ficou feito

- **15 lições nos 5 idiomas**: o que é a diabetes, tipo 1, tipo 2, gestacional, pré-diabetes, diagnóstico e acompanhamento; hidratos, fibra e índice glicémico, método do prato (com desenho), rótulos e açúcares escondidos, bebidas, horários; mexer o corpo, pés e olhos, dias de doença. Cada lição tem "Para levar" e as fontes (a internacional e a do país da pessoa).
- **Sinais de alerta**: açúcar baixo e açúcar alto, com sinais, o que fazer e "quando é urgente". O botão **Ligar** usa o número de emergência do país (112, 192, 999, 911, da mesma tabela dos perigos alimentares). Em Portugal e no Reino Unido mostra também a linha não urgente (SNS 24, NHS 111).
- **Unidades por país**: mg/dL em PT, ES, BR e EUA; mmol/L no Reino Unido.
- **Mitos e verdades** (9, tocar para ver a resposta) e **glossário** (9 palavras da consulta).
- **Sugestão pelo perfil**: se a pessoa autorizou os dados de saúde e tem diabetes no perfil, o módulo mostra primeiro a lição do seu tipo. O perfil é lido da API só para isto, fica em memória no ecrã e nunca vai para a IA.
- **Ligação às receitas**: "Receitas para diabéticos" abre as receitas já filtradas (pedido do Carlos). Aparece no início do módulo e no fim das lições de comida.
- **Aviso vermelho** (pedido do Carlos): quem tem diabetes no perfil e lê um **prato** com mais de 60 g de hidratos ou 10 g de açúcares, ou um **produto** com açúcares altos (semáforo vermelho), vê uma janela com a cor de perigo: o porquê, três ideias práticas, "Saber mais" (abre a lição certa) e a fonte. Informa, não proíbe. Abre uma vez por leitura e fecha com "Percebi" ou Esc.
- Sem IA e sem custos: o conteúdo vem de `@nutaveo/i18n` e só se descarrega o idioma da pessoa.
- 13 testes novos (173 no total): mesmas lições nos 5 idiomas, campos neutros iguais, fontes conhecidas, **sem doses de insulina ou medicamentos**, número de emergência sempre do país, unidades certas, ortografia de cada idioma, lição pelo perfil e quando o aviso vermelho aparece (e quando não).

## Regras seguidas (texto sensível de saúde)

- Educação, nunca diagnóstico: o diagnóstico é sempre "do médico, com análises".
- Sem doses de insulina nem de medicamentos. A "regra dos 15" (15 g de açúcar rápido na hipoglicemia) aparece como prática das equipas de saúde (ADA, CDC), "como indicado no plano da sua equipa".
- "Não pare medicamentos sem falar com o médico" repetido onde importa.
- Sinais graves encaminham para a emergência (pessoa inconsciente: nada pela boca, posição lateral de segurança, ligar).

## O que o Carlos tem de fazer

1. **Rever os textos com um profissional de saúde** (médico, enfermeiro de diabetes ou nutricionista), sobretudo os sinais de alerta.
2. pt-BR, es-ES, en-GB e en-US são traduções minhas; vale uma leitura de um nativo.
3. **Confirmar as ligações das fontes** em `packages/domain/src/diabetes.ts` (SNS 24, DGS e IDF apontam para a página inicial; as outras foram verificadas a 3 de dezembro de 2026, menos a do Ministério da Saúde, que não abriu daqui).
4. Confirmar os números de emergência e das linhas de saúde (são os mesmos dos perigos alimentares).

## Onde está cada coisa

| O quê | Onde |
| --- | --- |
| Lições, alertas, mitos, glossário por idioma | `packages/i18n/src/content/diabetes/<idioma>.json` |
| Tipos e carregamento | `packages/i18n/src/diabetes.ts` |
| Gavetas, ids, fontes, linhas de saúde, aviso vermelho | `packages/domain/src/diabetes.ts` |
| Textos da interface | `diab.*` nos 5 ficheiros de `packages/i18n/src/locales` |
| Ecrã do módulo | `apps/app/src/screens/Diabetes.tsx` |
| Desenho do prato, janela vermelha | `apps/app/src/diabetes/` |
| Testes | `apps/api/test/diabetes.test.ts` |

Acrescentar uma lição: o id em `diabetesLessonIds` e a entrada nos 5 JSON (um teste avisa se faltar num idioma).
