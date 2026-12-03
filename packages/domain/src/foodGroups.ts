/**
 * Módulo 6: dicionário de alimentos.
 *
 * Analogia: as tabelas oficiais são cinco estantes cheias de livros sem etiqueta de secção. Este ficheiro
 * é o bibliotecário: lê o nome de cada alimento (em inglês ou português) e diz em que prateleira fica
 * ("Carne de vaca", "Peixe gordo", "Fruta"...) e qual é a fotografia dessa prateleira.
 * Não toca na base de dados: é uma função pura, igual na API e na app.
 */

/** Prateleira com fotografia própria. As animais têm uma por animal ou tipo de peixe. */
export const foodSubjects = [
  // carnes
  "beef", "pork", "lamb", "chicken", "turkey", "duck", "game", "offal",
  // charcutaria
  "cured", "sausage",
  // peixes
  "salmon", "tuna", "cod", "oily", "whitefish",
  // marisco
  "shrimp", "shellfish", "squid",
  // ovos e lacticínios
  "eggs", "milk", "cheese", "yoghurt", "butter",
  // vegetais e outros
  "vegetables", "fruit", "legumes", "nuts", "cereals", "fats", "sweets", "drinks", "sauces", "dishes", "other",
] as const;
export type FoodSubject = (typeof foodSubjects)[number];

/** Secção do dicionário (o que a pessoa escolhe nos filtros). */
export const foodGroups = [
  "meat", "cured", "fish", "seafood", "eggs", "dairy",
  "vegetables", "fruit", "legumes", "nuts", "cereals", "fats", "sweets", "drinks", "sauces", "dishes", "other",
] as const;
export type FoodGroup = (typeof foodGroups)[number];

/** Animal = vem de um animal (carne, peixe, ovos, leite). Serve para a faixa "Origem animal". */
export const animalGroups: readonly FoodGroup[] = ["meat", "cured", "fish", "seafood", "eggs", "dairy"];
export const isAnimalGroup = (g: FoodGroup) => animalGroups.includes(g);

export const groupOfSubject: Record<FoodSubject, FoodGroup> = {
  beef: "meat", pork: "meat", lamb: "meat", chicken: "meat", turkey: "meat", duck: "meat", game: "meat", offal: "meat",
  cured: "cured", sausage: "cured",
  salmon: "fish", tuna: "fish", cod: "fish", oily: "fish", whitefish: "fish",
  shrimp: "seafood", shellfish: "seafood", squid: "seafood",
  eggs: "eggs",
  milk: "dairy", cheese: "dairy", yoghurt: "dairy", butter: "dairy",
  vegetables: "vegetables", fruit: "fruit", legumes: "legumes", nuts: "nuts", cereals: "cereals", fats: "fats",
  sweets: "sweets", drinks: "drinks", sauces: "sauces", dishes: "dishes", other: "other",
};

/** Sem acentos, minúsculas, só letras e números separados por espaço. */
export const plainFoodText = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const lists: Record<Exclude<FoodSubject, "other" | "dishes">, string> = {
  beef: "bovine bovina beef veal oxtail ox vaca vitela vitelao boi novilho bovino",
  pork: "pork pig piglet porco leitao suino",
  lamb: "lamb mutton goat kid borrego cabrito carneiro ovelha cordeiro",
  chicken: "chicken hen poultry frango galinha galo",
  turkey: "turkey peru",
  duck: "duck goose pato ganso",
  game: "rabbit venison pheasant grouse quail partridge hare game pigeon coelho veado javali perdiz codorniz faisao lebre pombo",
  offal: "haggis haggis liver kidney kidneys tripe tongue offal giblets figado rim rins tripas dobrada coracao lingua miudos moela",
  cured: "ham bacon salami prosciutto gammon pastrami mortadella pate luncheon presunto fiambre toucinho salame mortadela paio salpicao",
  sausage: "sausage sausages chorizo frankfurter frankfurters hotdog salsicha salsichas chourico linguica morcela alheira farinheira",
  salmon: "salmon trout salmao truta",
  tuna: "tuna bonito atum",
  cod: "cod bacalhau",
  oily: "bloater kipper kippers bloater kipper kippers sardine sardines mackerel herring anchovy anchovies pilchard sprat sardinha cavala carapau arenque anchova biqueirao sarda",
  whitefish:
    "mullet mullets tench perch pike carp catfish abrotea mullet mullets tench perch pike carp catfish abrotea haddock hake plaice sole bass bream halibut turbot pollock whiting tilapia pangasius eel monkfish swordfish fish pescada linguado robalo dourada dorado pargo enguia tamboril espadarte peixe salmonete garoupa cherne corvina merluza tilapia pescadinha",
  shrimp: "scampi langoustine shrimp shrimps prawn prawns camarao camaroes gamba gambas lobster lagosta crab caranguejo santola crayfish langostim",
  shellfish: "snail snails caracol caracois winkles snail snails caracol caracois winkles mussel mussels clam clams oyster oysters scallop scallops cockle cockles whelk shellfish mexilhao mexilhoes ameijoa ameijoas ostra ostras vieira berbigao lapas percebes marisco mariscos",
  squid: "squid octopus cuttlefish calamari lula lulas polvo choco sepia",
  eggs: "egg eggs omelette omelet ovo ovos omelete",
  milk: "milk leite cream nata",
  cheese: "cheese mozzarella cheddar parmesan feta ricotta brie queijo requeijao",
  yoghurt: "yogurt yoghurt iogurte kefir",
  butter: "butter manteiga",
  vegetables:
    "watercress borage capers caper coleslaw aipo chicoria repolho rucula endive chicory rocket parsnip swede sprouts rebentos bamboo tomato tomatoes lettuce carrot carrots onion onions garlic cabbage broccoli cauliflower spinach pepper peppers cucumber courgette zucchini aubergine eggplant mushroom mushrooms pumpkin squash leek leeks celery asparagus beetroot radish turnip kale potato potatoes cassava yam vegetable vegetables salad tomate alface cenoura cebola alho couve brocolos brocoli espinafres espinafre pimento pepino curgete beringela cogumelo cogumelos abobora alho nabo rabanete beterraba grelos agriao batata batatas mandioca inhame legume legumes hortalica salada chuchu quiabo jilo jiló",
  fruit:
    "litchi litchis lychee kumquat kumquats diospiro persimmon meloa feijoa jambo pinha jabuticaba cranberry cranberries rhubarb gooseberry gooseberries litchi litchis lychee kumquat kumquats diospiro persimmon meloa feijoa jambo pinha jabuticaba cranberry cranberries rhubarb gooseberry gooseberries apple apples pear pears banana bananas orange oranges lemon lemons grape grapes strawberry strawberries raspberry raspberries blueberry blueberries cherry cherries peach peaches plum plums apricot apricots melon watermelon pineapple mango kiwi fig figs date dates avocado grapefruit mandarin tangerine berries berry currant currants papaya pomegranate lime fruit maca pera laranja limao uva uvas morango morangos framboesa mirtilo cereja cerejas pessego ameixa ameixas damasco melao melancia ananas figo figos abacate tangerina mamao goiaba caju acai maracuja fruta",
  legumes: "bean beans lentil lentils chickpea chickpeas pea peas soya soy tofu hummus lupin lupins feijao feijoes lentilha lentilhas grao ervilha ervilhas fava favas soja tremoco tremocos",
  nuts: "nut nuts almond almonds walnut walnuts hazelnut hazelnuts cashew pistachio pistachios peanut peanuts seed seeds sesame chestnut chestnuts pecan coconut noz nozes amendoa amendoas avela avelas pistacio amendoim semente sementes sesamo castanha castanhas coco pinhao linhaca",
  cereals:
    "millet canjica crumpet crumpets muffin muffins pastry phyllo dough stuffing pancake pancakes waffle waffles semolina polenta bulgur millet canjica crumpet crumpets muffin muffins pastry phyllo dough stuffing pancake pancakes waffle waffles semolina polenta bulgur bread rice pasta spaghetti noodles noodle oat oats wheat flour cereal cereals corn maize barley rye couscous quinoa toast roll rolls bun buns cracker crackers tortilla muesli granola porridge bagel pao arroz massa massas esparguete aveia trigo farinha cereais milho cevada centeio cuscuz torrada broa tapioca macarrao",
  fats: "oil oils margarine lard dripping ghee shortening azeite oleo oleos margarina banha gordura",
  sweets:
    "wafer wafers flapjack flapjacks toffee toffees chewing gum jelly jellies candies cacau cocoa cacao madalena sonhos berlim donut donuts churros trufa truffle sugar honey jam chocolate candy sweet sweets biscuit biscuits cookie cookies cake cakes pudding dessert syrup caramel marshmallow tart tarts brownie doughnut acucar mel doce doces compota bolacha bolachas biscoito biscoitos bolo bolos pudim sobremesa xarope marmelada gelatina brigadeiro",
  drinks:
    "lager ale stout cocktail cocktails champagne port sherry brandy lager ale stout cocktail cocktails champagne port sherry brandy juice water tea coffee beer wine cider cola soda lemonade smoothie drink drinks beverage beverages liqueur spirits vodka whisky whiskey rum gin sumo agua cha cafe cerveja vinho refrigerante bebida bebidas aguardente licor",
  sauces:
    "nutmeg alecrim rosemary thyme sage mint saffron cumin turmeric cloves wasabi shoyu tahini miso nutmeg alecrim rosemary thyme sage mint saffron cumin turmeric cloves wasabi shoyu tahini miso sauce sauces ketchup mayonnaise mustard vinegar salt spice spices herb herbs basil parsley oregano cinnamon ginger stock gravy dressing pickle pickles curry paprika molho molhos maionese mostarda vinagre sal especiaria especiarias ervas manjericao salsa oregaos canela gengibre caldo picles colorau pimenta",
};

/** Palavras que fazem do alimento um prato feito ou uma sopa (ganham a todas as outras). */
const dishWords = new Set(
  "quiche quibe chamuca chilli soup soups stew casserole pie pies pizza lasagne lasagna sandwich sandwiches burger burgers pasty risotto curry nuggets sopa sopas estufado lasanha sanduiche hamburguer pizza empada empadas rissol rissois croquete croquetes feijoada caldeirada refeicao".split(" "),
);

type Override = { re: RegExp; subject: FoodSubject };
/** Casos em que a palavra sozinha engana (leite de soja não é leite; manteiga de amendoim não é manteiga). */
const overrides: Override[] = [
  { re: /\b(soya|soy|oat|oats|almond|rice|coconut|aveia|soja|amendoa|arroz|coco)\b.*\b(milk|drink|beverage|bebida|leite)\b/, subject: "drinks" },
  { re: /\b(milk|leite)\b.*\b(soya|soy|oat|almond|rice|coconut|aveia|soja|amendoa|arroz|coco)\b/, subject: "drinks" },
  { re: /\bbebida vegetal\b/, subject: "drinks" },
  { re: /\b(peanut butter|manteiga de amendoim|nut butter)\b/, subject: "nuts" },
  { re: /\b(cocoa butter|manteiga de cacau|shea butter)\b/, subject: "fats" },
  { re: /\b(ice cream|gelado|sorvete)\b/, subject: "sweets" },
  { re: /\b(juice|sumo|nectar)\b/, subject: "drinks" },
  { re: /\b(chocolate|chocolates)\b/, subject: "sweets" },
  { re: /\bcream (cracker|crackers)\b/, subject: "cereals" },
  { re: /\b(fish (finger|fingers|cake|cakes|stick|sticks)|nugget|nuggets)\b/, subject: "dishes" },
];

const wordToSubject = new Map<string, Exclude<FoodSubject, "other" | "dishes">>();
for (const [subject, text] of Object.entries(lists) as [Exclude<FoodSubject, "other" | "dishes">, string][]) {
  for (const w of text.split(/\s+/)) if (w && !wordToSubject.has(w)) wordToSubject.set(w, subject);
}
// Palavras comuns que não devem mandar sozinhas (carne/peixe genéricos ficam à espera de uma palavra mais específica).
const weak = new Set(["fish", "peixe", "game", "cream", "nata", "oil", "pepper", "date", "dates", "kid", "sole", "bass", "roll", "rolls", "bun", "seed", "seeds"]);

function lookup(token: string): Exclude<FoodSubject, "other" | "dishes"> | undefined {
  return (
    wordToSubject.get(token) ??
    (token.endsWith("es") ? wordToSubject.get(token.slice(0, -2)) : undefined) ??
    (token.endsWith("ies") ? wordToSubject.get(token.slice(0, -3) + "y") : undefined) ??
    (token.endsWith("s") ? wordToSubject.get(token.slice(0, -1)) : undefined)
  );
}

/**
 * Descobre a prateleira de um alimento pelo nome. A primeira palavra que sabemos reconhecer manda
 * ("Salmon, farmed" é salmão; "Vaca, bife" é vaca), a não ser que seja um prato feito ou um caso especial.
 */
export function classifyFood(name: string): { subject: FoodSubject; group: FoodGroup } {
  const text = plainFoodText(name);
  const tokens = text.split(" ").filter(Boolean);
  const done = (subject: FoodSubject) => ({ subject, group: groupOfSubject[subject] });

  for (const o of overrides) if (o.re.test(text)) return done(o.subject);
  if (tokens.some((t) => dishWords.has(t))) return done("dishes");

  let weakHit: Exclude<FoodSubject, "other" | "dishes"> | undefined;
  for (const t of tokens) {
    const s = lookup(t);
    if (!s) continue;
    if (weak.has(t)) {
      weakHit ??= s;
      continue;
    }
    return done(s);
  }
  return done(weakHit ?? "other");
}
