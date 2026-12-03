# Módulo 6: Dicionário de alimentos

Analogia: uma **biblioteca de fotografias com prateleiras**. À entrada há 34 prateleiras (carne de vaca, salmão, ovos, fruta...), cada uma com a sua fotografia. Abre-se uma prateleira, vê-se a lista de alimentos das tabelas oficiais, e cada alimento tem uma ficha: nutrientes, o que traz, como escolher e guardar, quem deve ter cuidado.

## O que ficou feito

- **13 654 alimentos** das tabelas oficiais (INSA, EFSA, TACO, CoFID, USDA) organizados em 17 grupos e 34 prateleiras (23 de origem animal, 11 vegetais e outros). Cada carne, peixe e laticínio tem a sua imagem, ao contrário do exemplo (um bife para todas).
- **Pesquisa** sem acentos, filtro por prateleira, "ver mais", opção de incluir tabelas de outros países.
- **Ficha completa**: nutrientes por 100 g (o que a tabela não mediu aparece como "A tabela não mediu"), destaques pelas regras de rotulagem da UE (Reg. 1924/2006), semáforos de gordura, saturados, açúcares e sal, textos "o que traz / como escolher / cuidados", fonte da tabela e aviso.
- **Comparar** dois alimentos lado a lado.
- **Favoritos** (coração), até 500 por pessoa.
- **Ligações**: do Supermercado (Módulo 4) "Ver no dicionário"; da ficha para os perigos relacionados (Módulo 10) e daí para os aditivos (Módulo 11).
- **5 idiomas** (pt-PT, pt-BR, es-ES, en-GB, en-US): 52 textos de interface, mais textos de 34 prateleiras e 17 grupos.
- 42 testes novos (134 no total, todos a passar).

## Privacidade (RGPD)

Os favoritos não são dados de saúde. Ficam na tabela `food_favorite`, entram na exportação da conta e apagam-se com a conta.

## Imagens

34 ilustrações criadas na Magnific (plano Premium do Carlos), cerca de 1 700 créditos (34 x 50). São ilustrativas e a app avisa. **Carlos: confirmar nos termos do plano a licença de uso comercial.**

## Custos

Zero de IA em funcionamento: tudo vem da base de dados.

## Limites conhecidos

- Os nomes da EFSA (Espanha) vêm em inglês; a USDA tem alguns produtos de marca.
- TACO e EFSA não medem açúcares (aparece "A tabela não mediu").
- Cerca de 8% dos alimentos ficam em "Outros": o classificador é por palavras.

## Onde está cada coisa

| O quê | Onde |
| --- | --- |
| Classificador | `packages/domain/src/foodGroups.ts` |
| Destaques, tipos, perigos | `packages/domain/src/dictionary.ts` |
| Textos das prateleiras | `packages/i18n/src/content/foods/*.json` |
| API | `apps/api/src/routes/foods.ts` |
| Migração | `apps/api/migrations/0005_modulo6_dicionario.sql` |
| Ecrã | `apps/app/src/screens/Dictionary.tsx` |
| Imagens | `apps/app/public/foods/*.webp` |

Se mudar o classificador, é preciso gerar de novo o bloco de UPDATE da migração com `apps/api/scripts/classify-foods.mts`; um teste avisa se ficarem desalinhados.

## O que o Carlos tem de fazer

1. Rever os textos com um profissional de saúde.
2. Confirmar a licença comercial das imagens Magnific.
