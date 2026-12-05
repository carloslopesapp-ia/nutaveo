# Painel admin: exercícios (Módulo 9)

Analogia: as fichas de treino saíram da gaveta do código e passaram para um arquivo (a base de dados). O painel escreve as fichas; a app só lê as que estão publicadas.

## O que foi feito
- **Base de dados** (migração `0017`): `exercise_category` (7 categorias de origem, nomes nos 5 idiomas) e `exercise`. A migração copia os **36 exercícios** que estavam no código, já **publicados**, com os textos nos 5 idiomas. Script usado: `apps/api/scripts/seed_exercises.ts`.
- **Painel**, menu *Exercícios*:
  - **Lista de exercícios**: filtros por categoria, nível, idade, material e estado + pesquisa (título em qualquer idioma ou código). Cada cartão mostra a 1.ª imagem, se tem vídeo e quantos idiomas faltam.
  - **Categorias**: criar, editar e apagar (o mesmo ecrã das categorias das receitas). Não se apaga uma categoria com exercícios.
  - **Material** (migração `0018`, tabela `exercise_equipment`): criar, editar e apagar material (cadeira, fita elástica, halteres…), com o nome nos 5 idiomas. Vêm 5 de origem. «Sem material» não se apaga (pode mudar de nome). Não se apaga material usado em exercícios. Mudar o código de um material muda-o também nos exercícios. A ficha, os filtros e a app usam esta lista.
  - **Imagens e vídeos**: a vista de sempre, agora com os exercícios da base de dados.
- **Ficha do exercício** (diferente da ficha de uma receita; guarda sozinha 1 segundo depois de mudares):
  1. Dados: categoria, nível (fácil, média, difícil), onde (em casa ou ao ar livre), material (sem material, cadeira, cabo de vassoura, fita elástica, bola de pilates), idades (16–29, 30–49, 50–64, 65+).
  2. Ritmo de referência: séries, cada série conta (repetições, segundos ou minutos), quantas, descanso, "os números valem para cada lado". Mostra logo como a app apresenta os números para cada idade (a app baixa-os para 50–64 e 65+).
  3. Textos nos **5 idiomas** (botões por idioma, com bolinha verde = completo, vermelha = falta): título, resumo, e as listas **Como fazer**, **Dicas** e **Benefícios** (juntar, tirar e mudar de ordem; até 12 linhas cada), mais um **Cuidado**.
  4. **Até 5 imagens** (WebP ou JPEG, 5 MB) e **1 vídeo** (MP4 ou WebM, 50 MB). A 1.ª imagem é a principal.
  5. Publicar / Passar a rascunho e Apagar.
- **App**: `GET /me/exercises?locale=` lê da base de dados só os publicados, com os textos no idioma da pessoa e as categorias. A ficha mostra as Dicas, os Benefícios e as imagens 2 a 5 (só as que existem). Categorias novas usam o ícone do haltere.

## Regras
1. **O código (slug) não muda** depois de criado: é o nome das imagens no R2 e a chave dos favoritos e do plano de cada pessoa. Não pode acabar em `-2` a `-5` (são os nomes das imagens extra).
2. **Material**: a app só mostra nos filtros o material que algum exercício publicado usa.
3. **Publicar** exige, nos 5 idiomas: título, resumo e pelo menos uma linha em Como fazer. Dicas, Benefícios e Cuidado são opcionais.
4. **Apagar** um exercício apaga também as imagens, o vídeo e tira-o dos favoritos e dos planos das pessoas. Para esconder sem apagar: *Passar a rascunho* (sai da app, os planos ficam guardados e voltam a aparecer quando se publica).
5. "Sem material" não se junta a outro material (a API corrige).
6. Linguagem informativa: os Benefícios dizem para que serve o exercício, sem promessas de saúde nem diagnósticos.

## R2 (bucket das receitas)
- 1.ª imagem: `exercises/<slug>.webp` (ou `.jpg`); imagens 2 a 5: `exercises/<slug>-2.webp` … `-5.webp`
- vídeo: `exercises/<slug>.mp4` (ou `.webm`)
- Públicos: `GET /exercises/<slug>/image`, `/image2` … `/image5`, `/video`.

## API (só ADMIN_EMAILS)
Ver o cabeçalho de `apps/api/src/routes/adminExercises.ts`. Imagens e vídeo pelas rotas de sempre: `PUT|DELETE /admin/media/exercises/<slug>/image|image2…image5|video`.

## Para ligar em produção (Carlos)
As migrações `0017` e `0018` correm sozinhas no deploy. Nada mais a configurar.

## Ainda não está feito
- Traduções do painel (chaves `admin.ex.*`) em pt-BR, es-ES e en: por rever.
- Dicas e Benefícios dos 36 exercícios estão vazios: falta escrever (ou pedir à IA um rascunho para rever).
- Os ficheiros `packages/domain/src/exercises.ts` e `packages/i18n/src/content/exercises/` ficam só como origem da migração e para os testes; a app já não os usa.
