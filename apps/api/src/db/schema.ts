/**
 * Tabelas da base de dados (Neon, Frankfurt).
 *
 * As 5 primeiras são do Better Auth (login). As restantes são da Nutaveo.
 * Dados de saúde (categoria especial do RGPD) vivem só em `health_profile`,
 * cifrados. Apagar um utilizador apaga tudo em cascata.
 */
import { bigint, boolean, foreignKey, index, integer, pgEnum, pgTable, primaryKey, real, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

// ---------- Better Auth ----------

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  /** Idioma dos emails (pt-PT, pt-BR, es-ES, en-GB, en-US). */
  locale: text("locale").notNull().default("pt-PT"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

/** Limite de tentativas (ex.: 3 tentativas de login por 10 s) partilhado entre Workers. */
export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

// ---------- Nutaveo ----------

export const sexEnum = pgEnum("sex", ["female", "male", "unspecified"]);
export const activityEnum = pgEnum("activity_level", ["sedentary", "light", "moderate", "active", "very_active"]);
export const dietEnum = pgEnum("diet", ["omnivore", "pescatarian", "vegetarian", "vegan"]);
export const consentTypeEnum = pgEnum("consent_type", ["terms", "health_data", "marketing"]);

/** Perfil pessoal e corporal. Não contém doenças (essas estão em health_profile). */
export const profile = pgTable("profile", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  displayName: text("display_name"),
  /** Só o ano (minimização de dados): chega para a idade e para cálculos. */
  birthYear: integer("birth_year"),
  sex: sexEnum("sex"),
  /** Mercado: PT, ES, BR, GB, US. */
  country: text("country"),
  heightCm: integer("height_cm"),
  weightKg: real("weight_kg"),
  activityLevel: activityEnum("activity_level"),
  diet: dietEnum("diet"),
  updatedAt: updatedAt(),
});

/**
 * Dados de saúde, cifrados com AES-GCM (chave HEALTH_DATA_KEY, fora da base de dados).
 * Só existe enquanto houver consentimento "health_data" ativo.
 */
export const healthProfile = pgTable("health_profile", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  ciphertext: text("ciphertext").notNull(),
  keyVersion: integer("key_version").notNull().default(1),
  updatedAt: updatedAt(),
});

/** Histórico de consentimentos: cada mudança é uma linha nova (prova exigida pelo RGPD). */
export const consent = pgTable(
  "consent",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: consentTypeEnum("type").notNull(),
    /** Versão do texto aceite (ex.: "2026-12-02"). */
    version: text("version").notNull(),
    granted: boolean("granted").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("consent_user_type_idx").on(t.userId, t.type)],
);

/** Registo de ações sensíveis. Sem dados de saúde; ao apagar a conta fica anónimo. */
export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  createdAt: createdAt(),
});

// ---------- Módulo 1: demo, pagamentos e créditos ----------

/** Leituras grátis já gastas (demo). Uma linha por conta. */
export const usageCounter = pgTable("usage_counter", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  plates: integer("plates").notNull().default(0),
  products: integer("products").notNull().default(0),
  updatedAt: updatedAt(),
});

/** Assinatura anual. Pagar de novo prolonga `endsAt`. */
export const subscription = pgTable("subscription", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  /** Último lembrete de renovação enviado (30, 7 ou 1 dias antes). 0 = nenhum para este `endsAt`. */
  reminderDays: integer("reminder_days").notNull().default(0),
  updatedAt: updatedAt(),
});

export const purchaseKindEnum = pgEnum("purchase_kind", ["subscription", "credits"]);
export const paymentStatusEnum = pgEnum("payment_status", ["pending", "paid", "failed", "expired", "refunded"]);

/**
 * Cada pagamento. Ao apagar a conta fica anónimo (user_id a null), porque a lei
 * fiscal obriga a guardar o registo da venda; a fatura é emitida e enviada pela Eupago.
 */
export const payment = pgTable(
  "payment",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    kind: purchaseKindEnum("kind").notNull(),
    provider: text("provider").notNull(),
    method: text("method").notNull(),
    country: text("country").notNull(),
    amountMinor: integer("amount_minor").notNull(),
    currency: text("currency").notNull(),
    status: paymentStatusEnum("status").notNull().default("pending"),
    /** Id da transação no fornecedor (ex.: trid da Eupago). */
    providerRef: text("provider_ref"),
    /** Dados para mostrar à pessoa (referência Multibanco, link do cartão). JSON. */
    display: text("display"),
    /** A pessoa pediu para começar já e aceitou perder o direito de arrependimento. */
    waiverAccepted: boolean("waiver_accepted").notNull().default(false),
    /** NIF/VAT opcional para a fatura. */
    taxId: text("tax_id"),
    createdAt: createdAt(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
  },
  (t) => [index("payment_user_idx").on(t.userId)],
);

/** Livro de créditos: cada entrada ou saída é uma linha (como um extrato). Saldo = soma. */
export const creditLedger = pgTable(
  "credit_ledger",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    delta: integer("delta").notNull(),
    /** subscription, pack, referral, agent_question, adjustment */
    reason: text("reason").notNull(),
    paymentId: text("payment_id"),
    createdAt: createdAt(),
  },
  (t) => [index("credit_ledger_user_idx").on(t.userId), uniqueIndex("credit_ledger_payment_uq").on(t.paymentId, t.reason)],
);

/** Avisos (webhooks) já tratados, para não contar o mesmo pagamento duas vezes. */
export const webhookEvent = pgTable("webhook_event", {
  id: text("id").primaryKey(),
  provider: text("provider").notNull(),
  receivedAt: createdAt(),
});

// ---------- Módulo 3: leitura de prato ----------

/**
 * Cada leitura de prato. Guarda só o que a IA viu (alimentos, gramas, nutrientes).
 * Os conselhos NÃO se guardam: dependem dos dados de saúde e calculam-se ao mostrar.
 * A foto vive no R2; `photoKey` fica a null quando a foto é apagada (prazo de 30 dias).
 */
export const plateReading = pgTable(
  "plate_reading",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** JSON: PlateFood[] */
    foods: text("foods").notNull(),
    confidence: text("confidence").notNull(),
    /** Modelo de IA que fez a leitura (para comparar qualidade). */
    model: text("model").notNull(),
    photoKey: text("photo_key"),
    createdAt: createdAt(),
  },
  (t) => [index("plate_reading_user_created_idx").on(t.userId, t.createdAt)],
);

// ---------- Módulo 4: supermercado ----------

/**
 * Tabelas oficiais de composição de alimentos (a "estante": um livro por país).
 * Valores por 100 g de parte comestível. Carregadas pelo script scripts/import-foods.ts.
 * source: insa, efsa, taco, cofid, usda (ver LICENSED_FOOD_TABLES em @nutaveo/domain).
 */
export const foodComposition = pgTable(
  "food_composition",
  {
    id: serial("id").primaryKey(),
    source: text("source").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    /** JSON: Nutrients por 100 g. */
    per100g: text("per100g").notNull(),
    /** Prateleira do dicionário (Módulo 6), vinda de classifyFood(name). Um teste confirma que não se desvia. */
    subject: text("subject").notNull().default("other"),
    /**
     * Nutrientes alargados por 100 g (vitaminas, gorduras mono/poli/trans, minerais...), JSON { chave: valor }.
     * Só tem as chaves que a tabela do país mede; chave em falta = "esta tabela não mede" (não é zero).
     */
    ext: text("ext"),
  },
  (t) => [
    uniqueIndex("food_composition_source_code_uq").on(t.source, t.code),
    index("food_composition_source_idx").on(t.source),
    index("food_composition_subject_idx").on(t.subject),
  ],
);

/** Módulo 6: alimentos que a pessoa marcou com o coração no dicionário. */
export const foodFavorite = pgTable(
  "food_favorite",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    source: text("source").notNull(),
    code: text("code").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.source, t.code] })],
);

/**
 * Cada leitura de um produto (fresco ou embalado). Valores por 100 g.
 * Os conselhos NÃO se guardam (dependem dos dados de saúde): calculam-se ao mostrar.
 */
export const productReading = pgTable(
  "product_reading",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** fresh | packaged */
    kind: text("kind").notNull(),
    name: text("name").notNull(),
    brand: text("brand"),
    barcode: text("barcode"),
    detail: text("detail"),
    isDrink: boolean("is_drink").notNull().default(false),
    /** insa, efsa, taco, cofid, usda, off, label, estimate */
    source: text("source").notNull(),
    foodCode: text("food_code"),
    /** JSON: Nutrients por 100 g. */
    per100g: text("per100g").notNull(),
    /** Termos de procura na tabela (frescos), para poder trocar o alimento. JSON: string[]. */
    searchTerms: text("search_terms"),
    ingredients: text("ingredients"),
    /** JSON: Allergen[] */
    allergens: text("allergens").notNull().default("[]"),
    /** JSON: códigos E (ex.: ["E330","E211"]) */
    additives: text("additives").notNull().default("[]"),
    nutriScore: text("nutri_score"),
    /** Validade: AAAA-MM-DD e tipo (use_by | best_before). */
    expiryDate: text("expiry_date"),
    expiryKind: text("expiry_kind"),
    /** Modelo de IA usado (null quando veio só do Open Food Facts). */
    model: text("model"),
    photoKey: text("photo_key"),
    createdAt: createdAt(),
  },
  (t) => [index("product_reading_user_created_idx").on(t.userId, t.createdAt)],
);

/** Supermercados de cada pessoa (criados na hora, na janela dos interesses). */
export const supermarket = pgTable(
  "supermarket",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Nome em minúsculas, para não haver "Continente" e "continente" repetidos. */
    nameKey: text("name_key").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("supermarket_user_name_uq").on(t.userId, t.nameKey)],
);

/**
 * Lista de interesses: "vi isto, um dia compro". O mesmo nome pode repetir-se
 * em supermercados diferentes (ex.: o mesmo azeite no Continente e no Pingo Doce).
 */
export const interestItem = pgTable(
  "interest_item",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    priceMinor: integer("price_minor"),
    currency: text("currency"),
    supermarketId: text("supermarket_id").references(() => supermarket.id, { onDelete: "set null" }),
    /** Foto no R2 (fica enquanto o item existir). */
    photoKey: text("photo_key"),
    readingId: text("reading_id").references(() => productReading.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("interest_item_user_idx").on(t.userId)],
);

/** Lista de compras: texto livre ou um item dos interesses. */
export const shoppingItem = pgTable(
  "shopping_item",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    done: boolean("done").notNull().default(false),
    interestId: text("interest_id").references(() => interestItem.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("shopping_item_user_idx").on(t.userId)],
);

// ---------- Módulo 5: receitas ----------

/**
 * O que cada pessoa marcou numa receita: favorita, gostei, quero experimentar.
 * As receitas em si vivem no código (packages/domain/src/recipes.ts); aqui só ficam as marcas.
 * Linha apagada quando as três marcas ficam a falso.
 */
export const recipeState = pgTable(
  "recipe_state",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    favorite: boolean("favorite").notNull().default(false),
    liked: boolean("liked").notNull().default(false),
    toTry: boolean("to_try").notNull().default(false),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("recipe_state_user_slug_uq").on(t.userId, t.slug)],
);

// ---------- Módulo 9: exercício físico em casa ----------

/**
 * Exercícios favoritos. Os exercícios em si vivem na tabela `exercise` (painel admin);
 * aqui só fica o que cada pessoa marcou. Sem linha = não é favorito.
 */
export const exerciseFavorite = pgTable(
  "exercise_favorite",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.slug] })],
);

/**
 * Plano de exercícios: um exercício num dia (AAAA-MM-DD), com a marca "feito".
 * A semana e o mês são só duas formas de ver os mesmos dias.
 */
export const exercisePlan = pgTable(
  "exercise_plan",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    slug: text("slug").notNull(),
    done: boolean("done").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("exercise_plan_user_date_slug_uq").on(t.userId, t.date, t.slug), index("exercise_plan_user_date_idx").on(t.userId, t.date)],
);

/** Categorias dos exercícios (braços e peito, pernas...): nomes nos 5 idiomas, geridas no painel. */
export const exerciseCategory = pgTable("exercise_category", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  names: text("names").notNull(),
  position: integer("position").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Material dos exercícios (cadeira, fita elástica...): nomes nos 5 idiomas, gerido no painel. "none" = sem material. */
export const exerciseEquipment = pgTable("exercise_equipment", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  names: text("names").notNull(),
  position: integer("position").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/**
 * Os exercícios (painel admin). O slug não muda depois de criado: é a chave das imagens/vídeos no R2
 * (exercises/<slug>.webp|mp4), dos favoritos e do plano de cada pessoa.
 * equipment, ages e texts guardam JSON (texts = { "pt-PT": { title, summary, steps[], care }, ... }).
 * Só os publicados chegam à app.
 */
export const exercise = pgTable(
  "exercise",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    categoryId: text("category_id")
      .notNull()
      .references(() => exerciseCategory.id, { onDelete: "restrict" }),
    equipment: text("equipment").notNull().default('["none"]'),
    ages: text("ages").notNull(),
    level: text("level").notNull().default("easy"),
    place: text("place").notNull().default("home"),
    sets: integer("sets").notNull().default(3),
    measure: text("measure").notNull().default("reps"),
    amount: integer("amount").notNull().default(10),
    restSec: integer("rest_sec").notNull().default(45),
    perSide: boolean("per_side").notNull().default(false),
    status: text("status").notNull().default("draft"),
    texts: text("texts").notNull(),
    position: integer("position").notNull().default(999),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("exercise_category_idx").on(t.categoryId, t.position)],
);

// ---------- Módulo 7: desperdício alimentar ----------

/**
 * Uma "leitura da despensa": o que a pessoa tem no frigorífico e na despensa (lista, sem fotos) e as
 * receitas que a IA propôs a seguir. Os artigos de aproveitamento vivem no código (packages/domain/src/waste.ts).
 * As fotos não se guardam: só a lista de alimentos. Apaga-se com a conta.
 */
export const wasteScan = pgTable(
  "waste_scan",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** JSON: PantryItem[] */
    items: text("items").notNull().default("[]"),
    photos: integer("photos").notNull().default(0),
    /** JSON: { count, recipes: WasteRecipe[] } (sem os dados que dependem do perfil). */
    suggestions: text("suggestions"),
    suggestionsAt: timestamp("suggestions_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("waste_scan_user_created_idx").on(t.userId, t.createdAt)],
);

// ---------- Painel admin: receitas na base de dados ----------

/**
 * Categorias de receitas (tradicional, vegana, vegetariana...), editáveis no painel.
 * `names` é um JSON { "pt-PT": "...", "pt-BR": "...", ... } com o nome nos 5 idiomas.
 */
export const recipeCategory = pgTable("recipe_category", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  names: text("names").notNull(),
  position: integer("position").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Refeições (pequeno-almoço, almoço, jantar...): mesma forma das categorias; a receita escolhe uma (ou nenhuma). */
export const recipeMeal = pgTable("recipe_meal", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  names: text("names").notNull(),
  position: integer("position").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/**
 * Etiquetas das receitas (lactose, glúten, vegano...). As 13 de origem não se apagam (a API calcula-as);
 * o Carlos pode criar mais e juntar palavras-chave que as aplicam sozinhas.
 */
export const recipeTag = pgTable("recipe_tag", {
  key: text("key").primaryKey(),
  names: text("names").notNull(),
  words: text("words").notNull().default(""),
  builtin: boolean("builtin").notNull().default(false),
  position: integer("position").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/**
 * Uma receita pertence a UM país e é escrita no idioma desse país. Os ingredientes só podem vir da
 * tabela oficial desse país (regra aplicada na API e também pela chave estrangeira de recipe_ingredient).
 */
export const recipe = pgTable(
  "recipe",
  {
    id: text("id").primaryKey(),
    country: text("country").notNull(),
    categoryId: text("category_id")
      .notNull()
      .references(() => recipeCategory.id, { onDelete: "restrict" }),
    /** Refeição (opcional); apagar uma refeição em uso é recusado. */
    mealId: text("meal_id").references(() => recipeMeal.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    /** Descrição curta por baixo do título. */
    description: text("description").notNull().default(""),
    status: text("status").notNull().default("draft"),
    servings: integer("servings").notNull().default(2),
    /** 1 (muito fácil) a 5 (difícil). */
    difficulty: integer("difficulty").notNull().default(1),
    prepMin: integer("prep_min").notNull().default(0),
    cookMin: integer("cook_min").notNull().default(0),
    /** Chave da imagem aceite no R2 (recipe-db/<id>.png|webp|jpg) e o pedido que a gerou. */
    imageKey: text("image_key"),
    imagePrompt: text("image_prompt").notNull().default(""),
    /** JSON: etiquetas juntadas e tiradas à mão por cima das calculadas. */
    tagsAdd: text("tags_add").notNull().default("[]"),
    tagsRemove: text("tags_remove").notNull().default("[]"),
    /** Custo aproximado pesquisado pela IA (cêntimos da moeda do país), com as fontes. */
    costMinMinor: integer("cost_min_minor"),
    costMaxMinor: integer("cost_max_minor"),
    costCurrency: text("cost_currency"),
    /** JSON: CostSource[] */
    costSources: text("cost_sources"),
    costNote: text("cost_note"),
    /** Supermercado escolhido para a pesquisa de preços (nome); vazio = qualquer. */
    costSupermarket: text("cost_supermarket"),
    costCheckedAt: timestamp("cost_checked_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("recipe_country_status_idx").on(t.country, t.status), index("recipe_category_idx").on(t.categoryId)],
);

/**
 * Ingrediente = uma linha da tabela oficial (source + code) e os gramas. A chave estrangeira obriga a que
 * o alimento exista; a API obriga a que a tabela seja a do país da receita.
 */
export const recipeIngredient = pgTable(
  "recipe_ingredient",
  {
    id: text("id").primaryKey(),
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipe.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    foodSource: text("food_source").notNull(),
    foodCode: text("food_code").notNull(),
    /** Gramas usadas nas contas (calculadas de qty + unit). */
    grams: real("grams").notNull(),
    /** Quantidade e unidade como a pessoa as escreveu (ex.: 1 dl, 2 tbsp, 300 g). */
    qty: real("qty").notNull().default(0),
    unit: text("unit").notNull().default("g"),
    /** Peso de 1 unidade em gramas (só se a unidade for "un", ex.: 1 ovo = 50 g). */
    unitGrams: real("unit_grams").notNull().default(0),
    /** Nome escrito à mão ("" = usa o nome da tabela do país). */
    label: text("label").notNull().default(""),
    note: text("note").notNull().default(""),
  },
  (t) => [
    index("recipe_ingredient_recipe_idx").on(t.recipeId, t.position),
    foreignKey({ columns: [t.foodSource, t.foodCode], foreignColumns: [foodComposition.source, foodComposition.code] }),
  ],
);

export const recipeStep = pgTable(
  "recipe_step",
  {
    id: text("id").primaryKey(),
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipe.id, { onDelete: "cascade" }),
    /** "step" = modo de preparo; "benefit" = benefícios para a saúde; "substitution" = substituições inteligentes. */
    kind: text("kind").notNull().default("step"),
    position: integer("position").notNull(),
    text: text("text").notNull(),
  },
  (t) => [index("recipe_step_recipe_idx").on(t.recipeId, t.position)],
);

/** Temperos de uma receita: nome livre + medida (não vêm da tabela nutricional nem entram nas contas). */
export const recipeSeasoning = pgTable(
  "recipe_seasoning",
  {
    id: text("id").primaryKey(),
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipe.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    name: text("name").notNull(),
    qty: real("qty").notNull().default(0),
    unit: text("unit").notNull().default("qb"),
  },
  (t) => [index("recipe_seasoning_recipe_idx").on(t.recipeId, t.position)],
);

/** Supermercados onde a IA pode procurar preços (o domínio limita a pesquisa ao site dele). */
export const priceStore = pgTable(
  "price_store",
  {
    id: text("id").primaryKey(),
    country: text("country").notNull(),
    name: text("name").notNull(),
    domain: text("domain").notNull(),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("price_store_country_domain_idx").on(t.country, t.domain)],
);
