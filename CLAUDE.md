# Nutaveo: regras para o Claude Code

## O produto
App PWA B2C de **educação alimentar** (não é emagrecimento nem venda de planos). Lê pratos e produtos de supermercado, mostra nutrientes, aditivos e perigos, aconselha pelo perfil (incl. diabetes) **sem nunca substituir o médico**. Mercados: PT, ES, BR, UK, US.

## Regras
- Idiomas: todo o texto visível vem de `packages/i18n` e existe nos 5 idiomas (pt-PT, pt-BR, es-ES, en-GB, en-US). Nada de texto fixo no código.
- Só a API (`apps/api`) toca na base de dados (Neon) e nas fotos (R2). App, admin e site falam com a API.
- Dados de saúde são categoria especial do RGPD: consentimento explícito, dados na UE, apagar e exportar conta.
- Linguagem informativa, nunca doses, diagnósticos ou prescrições.
- Os módulos ligam-se ao menu através de `apps/app/src/modules.ts`.
- Pagamentos passam por um adaptador (Eupago hoje; outros depois) para não prender o código a um fornecedor.
- Antes de commits, push, criar contas, guardar segredos ou publicar: perguntar ao Carlos.

## Uma sessão por módulo
O Carlos trabalha uma sessão por módulo. No fim de cada sessão, indicar o modelo e o esforço para a sessão seguinte, segundo `docs/SESSOES.md`.

## Comunicação
Carlos escreve em PT-PT e prefere respostas simples, em passos, com exemplos e analogias.
