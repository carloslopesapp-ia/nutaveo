# Módulo 2: Países e idiomas

## O que ficou feito

- **Ficha de cada país** em `packages/domain/src/markets.ts`: idioma, moeda, preço anual, imposto, medidas e regras de rótulo.
- **Deteção do país**: a API lê o cabeçalho `CF-IPCountry` que a Cloudflare junta a cada pedido. Não guardamos o IP nem o país detetado.
- **Idioma afinado pelo país**: um browser em "português" no Brasil abre em pt-BR; um browser em "English" nos EUA abre em en-US. Se a pessoa escolher outro idioma, fica guardado.
- **Perfil**: o país vem já sugerido. Nos EUA, altura em pés e polegadas e peso em libras (a base de dados guarda sempre cm e kg).
- **A minha conta**: nova secção "País e preço" com o preço no formato de cada país (49,90 €, R$ 149,90, £42.99, $54.99).
- 8 testes novos (16 no total), incluindo "nenhum idioma tem textos em falta".

Analogia: a Nutaveo é uma cadeia com 5 lojas. O `markets.ts` é a ficha de cada loja: que língua se fala, que moeda está na caixa, quanto custa a assinatura e se a balança pesa em kg ou em libras.

## Preços (aprovados pelo Carlos em 2026-12-02)

| País | Preço/ano | Imposto |
| --- | --- | --- |
| Portugal | 49,90 € | IVA 23% incluído |
| Espanha | 49,90 € | IVA 21% incluído |
| Brasil | R$ 149,90 | incluído (ajustado ao poder de compra) |
| Reino Unido | £42.99 | VAT 20% incluído |
| EUA | $54.99 | imposto local soma-se no pagamento |

Mudar um preço: editar `yearlyPriceMinor` (em cêntimos) em `packages/domain/src/markets.ts` e publicar. O pagamento a sério entra no Módulo 1.

## API
| Rota | Para quê |
| --- | --- |
| `GET /market` | País detetado, país sugerido e a ficha dos 5 mercados (pública, sem sessão) |
| `GET /me` | Passa a trazer `country` (o país do perfil) |

## O que o Carlos tem de fazer
Nada. Não há tabelas novas nem segredos novos. Depois de juntar o PR, abre https://api.nutaveo.com/market para ver o país detetado.

## Fica para depois
- Site nutaveo.com com páginas por idioma e preços por país (sessão do site).
- Lista de alergénios por país (EUA têm 9, Brasil tem a sua lista): entra no Módulo 4 (supermercado), que já sabe as regras de rótulo de cada país (`labelRules`).
