# Módulo 11: Aditivos

Analogia: um **dicionário de 133 entradas** com pesquisa. Cada entrada diz para que serve o aditivo, quem deve ter cuidado, se é vegano e o estatuto na UE e nos EUA. O Módulo 4 já usava esta base para avisar nos produtos; agora a pessoa pode também consultá-la diretamente.

Base: a do Carlos (`aditivos/aditivos_alimentares.json`, versão 3.0 de 2026-06-28), a mesma de `packages/domain/src/data/additives.pt-PT.json`.

## O que ficou feito

- **Ecrã Aditivos** no menu: pesquisa por código ou nome (sem acentos), filtro por função (23 funções, traduzidas) e filtros "com cuidados", "veganos", "vegetarianos" e "proibidos na UE".
- **Ficha de cada aditivo**: função, estatuto UE e EUA, quem deve ter cuidado (grupos traduzidos e texto original), possíveis efeitos, dieta (vegano e vegetariano), origem, alergénios e onde aparece (12 tipos de alimento).
- **Ligações**: no produto (Módulo 4), cada aditivo conhecido tem "Ver ficha do aditivo"; na ficha do E249 a E252 há "Ver a ficha de perigos: Nitritos e nitratos" e, na ficha de perigos, os códigos abrem o aditivo.
- **Códigos E**: uma linha como "E150a-d" ou "E306-309" cobre vários códigos; a procura entende "E 330", "e-330" ou "en:e150d". Esta lógica passou para `packages/domain/src/ecodes.ts` (a API e a app usam a mesma).
- **Texto livre só em português por agora**: nos outros idiomas aparece um aviso ("a tradução chega em breve"); tudo o resto (funções, grupos, estatuto, dieta, filtros, interface) está nos 5 idiomas. O português do Brasil lê o texto em pt-PT sem aviso.
- **DDA não é mostrada**: a base tem a dose diária admissível (ex.: "0 a 5 mg/kg"), mas a regra da Nutaveo é nunca dar doses. Um teste garante que não aparece. Se o Carlos quiser mostrar, é decisão dele (e um texto a explicar que é um limite regulamentar, não uma recomendação).
- 9 testes novos: o conteúdo tem de bater certo com a base que a API usa nos conselhos (funções, cuidados, vegano, alergénios) e os 5 idiomas têm as mesmas chaves.

## O que o Carlos tem de fazer

1. **Decidir quando traduzir os textos dos 133 aditivos** (nome, função, efeitos, origem, quem deve ter cuidado, onde aparece) para es-ES, en-GB e en-US (e, se quiser, pt-BR). São ~85 KB de texto. Recomendo uma sessão curta à parte com **Haiku 5.5** (`/model`), como já estava previsto. Como fazer:
   - copiar `packages/i18n/src/content/additives/pt-PT.json` para `<idioma>.json` e traduzir só estes campos: `name`, `category`, `functionText`, `foods`, `adverse`, `origin`, `whoShouldAvoid`, `allergenText`, `veganNote` (o resto fica igual);
   - acrescentar o idioma em `loaders` em `packages/i18n/src/additives.ts` (o aviso deixa de aparecer sozinho);
   - estender o teste `apps/api/test/additives-browse.test.ts` para os campos que não mudam.
2. **Revisão por um profissional de saúde** do que a base diz sobre "quem deve ter cuidado" (ex.: "doentes oncológicos" nos nitritos) antes do lançamento.
3. Nada novo na Cloudflare, na base de dados ou na Política de Privacidade.

## Onde está cada coisa

| O quê | Onde |
| --- | --- |
| Conteúdo (neutro + texto pt-PT) | `packages/i18n/src/content/additives/pt-PT.json` |
| Tipos e carregamento | `packages/i18n/src/additives.ts` |
| Códigos E | `packages/domain/src/ecodes.ts` |
| Textos da interface | `additives.*` nos 5 ficheiros de `packages/i18n/src/locales` |
| Ecrã | `apps/app/src/screens/Additives.tsx` |
| Testes | `apps/api/test/additives-browse.test.ts` |

O ficheiro de conteúdo deriva da base do Módulo 4. Se a base mudar, o teste "os campos calculados coincidem" falha até o conteúdo ser atualizado.

## Custos
Zero (sem IA nem API).

## Fica para depois
- Traduzir os textos livres (ponto 1 acima).
- Estatuto legal com mais detalhe por país (hoje é um resumo UE e EUA; ES, UK, BR e PT seguem a UE ou mencionam só os EUA como referência).
- Mostrar aditivos "parecidos" ou alternativas sem aditivo (exige uma decisão sobre o que a Nutaveo recomenda).
