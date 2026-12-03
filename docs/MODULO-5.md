# Módulo 5: Receitas

**Analogia:** um livro de receitas onde cada ingrediente já traz a sua "etiqueta nutricional" (vinda das tabelas oficiais) e o livro soma tudo sozinho para dizer o que tem o prato.

## O que foi feito
- 20 receitas iniciais em 17 categorias (tradicionais, vegetarianas, veganas, económicas, rápidas, crianças, baixa caloria, sumos, batidos, chás, diabéticos, sem lactose, sem glúten, sem açúcar, molhos, air fryer, águas aromatizadas).
- Cada receita: título, imagem (por agora um ícone da categoria), ingredientes com nutrientes de cada um, modo de preparação, tempo de preparação e de cozedura, porções, dificuldade, faixa de preço e valores nutricionais (por porção e total).
- Marcas por pessoa: favorita, gosto, quero experimentar. Partilha pelo telemóvel (ou copia o texto).
- Botão "Adicionar à lista de compras" (ingredientes, sem repetir os que já lá estão) e atalho para a lista do Módulo 4.
- Aviso de alergénios/dieta do perfil (o perfil de saúde fica só no servidor, nunca vai para a IA nem é devolvido).

## De onde vêm os números
- As receitas vivem em `packages/domain/src/recipes.ts` (ingredientes e quantidades) e os textos em `packages/i18n/src/content/recipes/` (5 idiomas).
- Os nutrientes são **calculados na API** somando os ingredientes na tabela do país: INSA (PT), EFSA (ES), TACO (BR), CoFID (UK), USDA (US). Quando falta um nutriente, completa com a tabela seguinte e a ficha diz-o. A fonte aparece sempre.
- Preços: faixa indicativa em euros × fator do país (PT 1, ES 1,05, BR 4,2, GB 0,9, US 1,2), na moeda local. São estimativas, não preços de loja.
- Os testes verificam: categorias coerentes (ex.: "vegana" sem produtos animais), alergénios, calorias plausíveis contra a USDA, limites das receitas para diabéticos e baixa caloria.

## API
| Rota | Para quê |
| --- | --- |
| `GET /me/recipes` | lista (com marcas e preço do país) |
| `GET /me/recipes/:slug` | ficha completa |
| `PUT /me/recipes/:slug/state` | favorita / gosto / experimentar |
| `POST /me/shopping/batch` | junta ingredientes à lista de compras |
| `GET /recipes/:slug/image` | imagem pública (R2 `recipes/<slug>.webp` ou `.jpg`) |

Base de dados: tabela `recipe_state` (apaga-se com a conta e vai na exportação RGPD).

## Linguagem de saúde
Só informativa. Nas receitas para diabéticos e dietas especiais aparece "Não substitui o teu médico". Sem doses nem prescrições.

## O que o Carlos tem de fazer
1. **Imagens:** carregar para o R2 ficheiros `recipes/<slug>.webp` (ex.: `recipes/caldo-verde.webp`). Sem imagem, a app mostra o ícone. (Decidido: sem gastar créditos Magnific por agora.)
2. **Revisão por profissional de saúde** das etiquetas "diabéticos", "sem açúcar" e "baixa caloria".
3. **Confirmar os preços indicativos** e o fator por país.
4. **Migração:** o ficheiro `0005_modulo5_receitas.sql` tem o mesmo número do Módulo 6 (PR 9). Depois de o PR 9 fundir, renumerar para `0006` e regenerar (`drizzle-kit generate`).

## Fica para depois (backlog)
Mais receitas (alvo: 100+ por categoria equilibrada), receitas da época, rankings por nutriente, ligação ao dicionário de alimentos (Módulo 6), receitas no admin, script de carregamento de imagens.
