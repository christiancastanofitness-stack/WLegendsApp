/* W Legends client portal: nutrition reference data.
   FOODS are values per 100 g, written from USDA FoodData Central reference entries and typical product labels.
   A live build should look these up from the FoodData Central API instead of this starter table.
   Line format: id|name|kcal|protein|carbs|fat|flags|household unit|grams in that unit
   Flags: m meat, f fish, s shellfish, e egg, d dairy, g gluten, n tree nuts, p peanuts, y soy, h honey. */
window.WLN = {
FOODS: `
chicken|Chicken breast, cooked|165|31|0|3.6|m|1 breast|170
thigh|Chicken thigh, cooked|209|26|0|10.9|m|1 thigh|110
turkeyg|Ground turkey 93% lean, cooked|213|27.1|0|11.6|m|1 patty|113
turkey|Turkey breast, roasted|147|30.1|0|2.1|m|3 slices|85
beef90|Ground beef 90% lean, cooked|217|26.1|0|11.8|m|1 patty|113
sirloin|Sirloin steak, grilled|183|30.5|0|5.8|m|1 steak|170
flank|Flank steak, grilled|192|27.7|0|8.2|m|1 portion|150
pork|Pork tenderloin, roasted|143|26.2|0|3.5|m|1 portion|140
bacon|Bacon, cooked|541|37|1.4|42|m|1 slice|8
jerky|Beef jerky|410|33.2|11|25.6|m|1 oz|28
salmon|Salmon, cooked|206|22.1|0|12.4|f|1 fillet|150
smsalmon|Smoked salmon|117|18.3|0|4.3|f|3 slices|85
tuna|Tuna, canned in water|116|25.5|0|0.8|f|1 can|140
cod|Cod, cooked|105|22.8|0|0.9|f|1 fillet|180
tilapia|Tilapia, cooked|128|26.2|0|2.7|f|1 fillet|115
shrimp|Shrimp, cooked|99|24|0.2|0.3|s|10 large|85
egg|Egg, whole, cooked|155|12.6|1.1|10.6|e|1 large|50
eggwhite|Egg whites|52|10.9|0.7|0.2|e|1 white|33
tofu|Tofu, firm|144|17.3|2.8|8.7|y|1/2 block|200
tempeh|Tempeh|192|20.3|7.6|10.8|y|1/2 block|113
edamame|Edamame, shelled|121|11.9|8.9|5.2|y|1 cup|155
lentils|Lentils, cooked|116|9|20.1|0.4||1 cup|198
blackbeans|Black beans, cooked|132|8.9|23.7|0.5||1 cup|172
chickpeas|Chickpeas, cooked|164|8.9|27.4|2.6||1 cup|164
kidney|Kidney beans, cooked|127|8.7|22.8|0.5||1 cup|177
yogurt0|Greek yogurt, nonfat plain|59|10.2|3.6|0.4|d|1 cup|245
yogurt2|Greek yogurt, 2% plain|73|9.9|3.9|1.9|d|1 cup|245
cottage|Cottage cheese, 2%|84|11|4.3|2.3|d|1 cup|226
milk2|Milk, 2%|50|3.3|4.8|2|d|1 cup|244
milkw|Milk, whole|61|3.2|4.8|3.3|d|1 cup|244
almondmilk|Almond milk, unsweetened|15|0.6|0.6|1.2|n|1 cup|240
cheddar|Cheddar cheese|403|22.9|3.1|33.3|d|1 slice|28
mozz|Mozzarella, part skim|254|24.3|2.8|15.9|d|1 stick|28
feta|Feta cheese|264|14.2|4.1|21.3|d|1/4 cup|38
parm|Parmesan|392|35.8|3.2|25.8|d|1 tbsp|5
butter|Butter|717|0.9|0.1|81.1|d|1 tbsp|14
creamcheese|Cream cheese|350|6.2|5.5|34.4|d|1 tbsp|15
whey|Whey protein powder|400|83|6.7|3.3|d|1 scoop|30
plantpro|Plant protein powder|390|72|12|7||1 scoop|33
proteinbar|Protein bar|333|33|37|12|d|1 bar|60
rice|White rice, cooked|130|2.7|28.2|0.3||1 cup|158
brownrice|Brown rice, cooked|123|2.7|25.6|1||1 cup|195
quinoa|Quinoa, cooked|120|4.4|21.3|1.9||1 cup|185
oats|Rolled oats, dry|379|13.2|67.7|6.5||1/2 cup|40
oatmeal|Oatmeal, cooked|71|2.5|12|1.5||1 cup|234
pasta|Pasta, cooked|158|5.8|30.9|0.9|g|1 cup|140
wwpasta|Whole wheat pasta, cooked|149|6|30.1|1.7|g|1 cup|140
couscous|Couscous, cooked|112|3.8|23.2|0.2|g|1 cup|157
wwbread|Whole wheat bread|252|12.5|42.7|3.5|g|1 slice|32
sourdough|Sourdough bread|272|10.8|51.9|2.4|g|1 slice|50
tortilla|Flour tortilla|306|8.2|49.4|8|g|1 large|70
corntort|Corn tortilla|218|5.7|44.6|2.9||1 tortilla|24
bagel|Bagel, plain|257|10|50.9|1.6|g|1 bagel|95
muffin|English muffin|227|8.9|44.2|1.7|g|1 muffin|57
potato|Potato, baked|93|2.5|21.2|0.1||1 medium|173
sweetpot|Sweet potato, baked|90|2|20.7|0.2||1 medium|150
granola|Granola|450|10|65|16|gn|1/4 cup|30
ricecake|Rice cakes|387|8.2|81.5|2.8||1 cake|9
pancake|Pancakes|227|6.4|28.3|9.7|gde|1 pancake|38
banana|Banana|89|1.1|22.8|0.3||1 medium|118
apple|Apple|52|0.3|13.8|0.2||1 medium|182
blueberries|Blueberries|57|0.7|14.5|0.3||1 cup|148
strawberries|Strawberries|32|0.7|7.7|0.3||1 cup|152
raspberries|Raspberries|52|1.2|11.9|0.7||1 cup|123
berries|Mixed berries, frozen|50|0.7|12|0.3||1 cup|140
orange|Orange|47|0.9|11.8|0.1||1 medium|131
grapes|Grapes|69|0.7|18.1|0.2||1 cup|151
pineapple|Pineapple|50|0.5|13.1|0.1||1 cup|165
mango|Mango|60|0.8|15|0.4||1 cup|165
watermelon|Watermelon|30|0.6|7.6|0.2||1 cup|152
avocado|Avocado|160|2|8.5|14.7||1/2 avocado|68
dates|Medjool dates|277|1.8|75|0.2||1 date|24
lemon|Lemon juice|22|0.4|6.9|0.2||1 tbsp|15
oj|Orange juice|45|0.7|10.4|0.2||1 cup|248
broccoli|Broccoli, cooked|35|2.4|7.2|0.4||1 cup|156
spinach|Spinach|23|2.9|3.6|0.4||1 cup|30
kale|Kale|35|2.9|4.4|1.5||1 cup|21
romaine|Romaine and mixed greens|17|1.2|3.3|0.3||1 cup|47
pepper|Bell pepper|31|1|6|0.3||1 pepper|119
tomato|Tomato|18|0.9|3.9|0.2||1 medium|123
cucumber|Cucumber|15|0.7|3.6|0.1||1/2 cucumber|150
onion|Onion|40|1.1|9.3|0.1||1/2 onion|55
garlic|Garlic|149|6.4|33.1|0.5||1 clove|3
mushrooms|Mushrooms|22|3.1|3.3|0.3||1 cup|70
zucchini|Zucchini|17|1.2|3.1|0.3||1 medium|196
asparagus|Asparagus, cooked|22|2.4|4.1|0.2||6 spears|90
greenbeans|Green beans, cooked|35|1.9|7.9|0.3||1 cup|125
carrots|Carrots|41|0.9|9.6|0.2||1 medium|61
cauliflower|Cauliflower|25|1.9|5|0.3||1 cup|107
cabbage|Cabbage|25|1.3|5.8|0.1||1 cup|89
corn|Corn kernels|96|3.4|21|1.5||1/2 cup|82
peas|Green peas|84|5.4|15.6|0.2||1/2 cup|80
salsa|Salsa|29|1.4|6.7|0.2||2 tbsp|32
marinara|Marinara sauce|51|1.4|8.1|1.5||1/2 cup|125
oliveoil|Olive oil|884|0|0|100||1 tbsp|13.5
almonds|Almonds|579|21.2|21.6|49.9|n|1 oz|28
walnuts|Walnuts|654|15.2|13.7|65.2|n|1 oz|28
cashews|Cashews|553|18.2|30.2|43.9|n|1 oz|28
pb|Peanut butter|598|22.2|22.3|51.4|p|1 tbsp|16
almondbutter|Almond butter|614|21|18.8|55.5|n|1 tbsp|16
chia|Chia seeds|486|16.5|42.1|30.7||1 tbsp|12
flax|Ground flaxseed|534|18.3|28.9|42.2||1 tbsp|7
hemp|Hemp hearts|553|31.6|8.7|48.8||1 tbsp|10
pumpkinseeds|Pumpkin seeds|559|30.2|10.7|49.1||1 oz|28
hummus|Hummus|166|7.9|14.3|9.6||2 tbsp|30
tahini|Tahini|595|17|21.2|53.8||1 tbsp|15
darkchoc|Dark chocolate, 70 to 85%|598|7.8|45.9|42.6||1 square|10
coconutmilk|Coconut milk, canned|197|2|2.8|21.3||1/4 cup|60
honey|Honey|304|0.3|82.4|0|h|1 tbsp|21
maple|Maple syrup|260|0|67|0.1||1 tbsp|20
soy|Soy sauce|53|8.1|4.9|0.6|yg|1 tbsp|16
balsamic|Balsamic vinegar|88|0.5|17|0||1 tbsp|16
cocoa|Cocoa powder, unsweetened|228|19.6|57.9|13.7||1 tbsp|5
pizza|Cheese pizza|266|11.4|33.3|9.7|gd|1 slice|107
fries|French fries|312|3.4|41.4|14.7||1 medium order|117
chips|Tortilla chips|489|7|65|22||1 oz|28
icecream|Vanilla ice cream|207|3.5|23.6|11|d|1/2 cup|66
wine|Wine|85|0.1|2.6|0||1 glass|147
beer|Beer|43|0.5|3.6|0|g|1 can|355
coffee|Coffee, black|1|0.1|0|0||1 cup|240
`,

/* Line format: id|title|category|minutes|servings|food:grams;food:grams|step~step
   Macros are never typed in. They are worked out from the ingredients above. */
RECIPES: `
b1|Protein overnight oats|Breakfast|5|1|oats:60;whey:30;chia:12;almondmilk:240;blueberries:75|Stir the oats, protein powder, chia and almond milk in a jar.~Chill overnight, or at least 4 hours.~Top with the blueberries and eat cold.
b2|Egg and avocado toast|Breakfast|10|1|sourdough:100;egg:100;avocado:68;tomato:60|Toast the bread.~Fry or poach the eggs.~Mash the avocado onto the toast, add the tomato and eggs, and season.
b3|Greek yogurt power bowl|Breakfast|5|1|yogurt0:250;granola:30;strawberries:100;hemp:10;honey:10|Spoon the yogurt into a bowl.~Top with the strawberries, granola and hemp hearts.~Finish with the honey.
b4|Spinach and feta scramble|Breakfast|10|1|egg:150;eggwhite:100;spinach:60;feta:30;oliveoil:5;wwbread:32|Wilt the spinach in the oil over medium heat.~Add the eggs and whites and stir until just set.~Fold in the feta and serve with the toast.
b5|Banana protein pancakes|Breakfast|15|1|banana:118;egg:100;oats:40;whey:30;blueberries:50;maple:10|Blend the banana, eggs, oats and protein powder until smooth.~Cook small pancakes in a nonstick pan, about 2 minutes a side.~Top with the blueberries and maple syrup.
b6|Breakfast burrito|Breakfast|12|1|tortilla:70;egg:100;eggwhite:60;blackbeans:60;cheddar:20;salsa:40;avocado:34|Scramble the eggs and whites.~Warm the beans and the tortilla.~Fill with the eggs, beans, cheese, salsa and avocado, then roll.
b7|Smoked salmon bagel|Breakfast|5|1|bagel:95;smsalmon:85;creamcheese:20;cucumber:40;lemon:5|Toast the bagel.~Spread with the cream cheese.~Layer on the salmon and cucumber and finish with lemon.
b8|Tofu veggie scramble|Breakfast|15|1|tofu:200;pepper:80;spinach:50;onion:40;oliveoil:7;wwbread:64|Cook the onion and pepper in the oil until soft.~Crumble in the tofu, season and cook 5 minutes.~Stir in the spinach and serve with the toast.
b9|Cottage cheese berry bowl|Breakfast|3|1|cottage:250;raspberries:100;walnuts:15;honey:10|Spoon the cottage cheese into a bowl.~Top with the raspberries and walnuts.~Finish with the honey.
b10|Steak and eggs|Breakfast|20|1|sirloin:150;egg:100;potato:150;spinach:40;oliveoil:5|Dice the potato and pan fry it in the oil until golden.~Sear the steak to your liking and rest it.~Fry the eggs, wilt the spinach and plate it all.
l1|Chicken burrito bowl|Lunch|15|1|chicken:150;rice:180;blackbeans:80;corn:50;salsa:60;avocado:50;romaine:40|Warm the rice, beans and corn.~Slice the chicken.~Build the bowl over the greens and top with salsa and avocado.
l2|Turkey taco bowl|Lunch|15|1|turkeyg:150;brownrice:150;pepper:80;salsa:50;cheddar:20;romaine:50|Brown the turkey with the pepper and your taco spices.~Warm the rice.~Serve over the greens with salsa and cheese.
l3|Salmon quinoa bowl|Lunch|20|1|salmon:140;quinoa:160;cucumber:80;edamame:60;avocado:40;soy:10|Roast or pan sear the salmon, about 10 minutes.~Warm the quinoa and edamame.~Build the bowl and dress with the soy sauce.
l4|Tuna salad wrap|Lunch|8|1|tuna:130;yogurt2:40;cucumber:50;tortilla:70;romaine:40;lemon:5|Mix the tuna, yogurt, diced cucumber and lemon. Season.~Lay the greens on the tortilla and add the tuna.~Roll tight and slice.
l5|Mediterranean chicken salad|Lunch|10|1|chicken:150;romaine:100;cucumber:80;tomato:80;chickpeas:80;feta:30;oliveoil:10;lemon:10|Chop the vegetables and slice the chicken.~Toss with the chickpeas and feta.~Dress with the oil and lemon.
l6|Steak and sweet potato plate|Lunch|25|1|flank:150;sweetpot:200;asparagus:120;oliveoil:7|Roast the sweet potato at 425°F until soft.~Sear the steak 3 to 4 minutes a side and rest it.~Cook the asparagus in the oil and plate.
l7|Lentil power bowl|Lunch|10|1|lentils:200;quinoa:120;kale:60;carrots:60;tahini:15;lemon:10|Warm the lentils and quinoa.~Massage the kale with the lemon and shred the carrots.~Build the bowl and drizzle with tahini.
l8|Chicken marinara pasta|Lunch|15|1|pasta:180;chicken:140;marinara:120;spinach:40;parm:10|Warm the marinara and wilt in the spinach.~Toss with the pasta and sliced chicken.~Finish with the parmesan.
l9|Shrimp rice bowl|Lunch|12|1|shrimp:170;rice:200;broccoli:100;edamame:40;soy:15;oliveoil:5|Sear the shrimp in the oil, 2 minutes a side.~Warm the rice, broccoli and edamame.~Build the bowl and add the soy sauce.
l10|Turkey avocado sandwich|Lunch|5|1|wwbread:64;turkey:110;avocado:50;tomato:50;romaine:20;mozz:20|Toast the bread if you like.~Layer the turkey, cheese, tomato, greens and avocado.~Slice and serve.
l11|Chickpea hummus wrap|Lunch|5|1|tortilla:70;hummus:60;chickpeas:100;cucumber:60;tomato:60;spinach:30|Spread the hummus over the tortilla.~Add the chickpeas and vegetables.~Roll tight and slice.
d1|Garlic butter salmon with rice|Dinner|20|1|salmon:160;rice:180;broccoli:150;butter:7;garlic:5|Sear the salmon skin side down, then flip, about 8 minutes in all.~Melt the butter with the garlic and spoon it over.~Serve with the rice and broccoli.
d2|Turkey meatballs and pasta|Dinner|25|1|turkeyg:150;wwpasta:170;marinara:130;zucchini:80;parm:10|Roll the seasoned turkey into meatballs and bake at 400°F for 15 minutes.~Simmer the marinara with the diced zucchini.~Toss with the pasta, then add the meatballs and parmesan.
d3|Sirloin, potatoes and green beans|Dinner|30|1|sirloin:170;potato:220;greenbeans:120;oliveoil:7|Roast the potato wedges at 425°F for 25 minutes.~Sear the steak and rest it 5 minutes.~Cook the green beans in the oil and plate.
d4|Chicken stir fry|Dinner|15|1|chicken:160;rice:180;pepper:80;broccoli:80;carrots:50;soy:15;oliveoil:7;garlic:5|Stir fry the vegetables and garlic in the oil over high heat.~Add the sliced chicken and soy sauce.~Serve over the rice.
d5|Lemon cod with potatoes|Dinner|25|1|cod:200;potato:220;asparagus:120;oliveoil:10;lemon:10|Roast the potatoes at 425°F for 20 minutes.~Add the cod and asparagus with the oil and roast 10 more.~Finish with the lemon.
d6|Beef and broccoli|Dinner|15|1|flank:150;broccoli:150;rice:180;soy:15;oliveoil:5;garlic:5|Slice the steak thin and sear it hot in the oil.~Add the broccoli, garlic and soy sauce and toss 3 minutes.~Serve over the rice.
d7|Tofu coconut curry|Dinner|20|1|tofu:180;coconutmilk:80;pepper:80;spinach:50;rice:180;onion:40;garlic:5|Cook the onion, garlic and pepper until soft.~Add the tofu, coconut milk and your curry spices and simmer 8 minutes.~Stir in the spinach and serve over the rice.
d8|Turkey chili|Dinner|40|4|turkeyg:500;kidney:400;blackbeans:240;tomato:400;onion:150;pepper:150;oliveoil:15;garlic:10|Brown the turkey with the onion, pepper and garlic in the oil.~Add the tomatoes, beans and chili spices.~Simmer 25 minutes. Keeps 4 days in the fridge.
d9|Chicken fajita plate|Dinner|15|1|chicken:160;pepper:120;onion:60;corntort:72;avocado:40;salsa:50;oliveoil:7|Sear the sliced pepper and onion in the oil over high heat.~Add the chicken and fajita spices.~Serve in the warm tortillas with avocado and salsa.
d10|Pork tenderloin with quinoa|Dinner|25|1|pork:160;quinoa:170;zucchini:120;oliveoil:7|Sear the pork, then roast at 400°F until it reaches 145°F inside. Rest it.~Cook the zucchini in the oil.~Slice the pork and serve over the quinoa.
d11|Shrimp tacos|Dinner|12|1|shrimp:150;corntort:72;cabbage:60;avocado:40;yogurt0:30;salsa:40;lemon:5|Sear the seasoned shrimp 2 minutes a side.~Warm the tortillas.~Fill with shrimp, cabbage, avocado, salsa and a spoon of yogurt.
d12|Tempeh grain bowl|Dinner|15|1|tempeh:120;brownrice:170;broccoli:100;carrots:50;soy:12;tahini:10|Pan fry the sliced tempeh until golden.~Warm the rice and vegetables.~Build the bowl and dress with soy sauce and tahini.
s1|Apple and peanut butter|Snack|2|1|apple:182;pb:24|Slice the apple.~Serve with the peanut butter.
s2|Greek yogurt and berries|Snack|2|1|yogurt0:200;blueberries:80;honey:7|Spoon the yogurt into a bowl.~Top with the berries and honey.
s3|Turkey roll ups|Snack|3|1|turkey:100;mozz:30;cucumber:80|Lay out the turkey slices.~Add the cheese and cucumber and roll.
s4|Hummus and veggies|Snack|3|1|hummus:60;carrots:100;cucumber:80;pepper:60|Slice the vegetables.~Serve with the hummus.
s5|Cottage cheese and pineapple|Snack|2|1|cottage:200;pineapple:100|Spoon the cottage cheese into a bowl.~Top with the pineapple.
s6|Trail mix handful|Snack|1|1|almonds:15;cashews:10;darkchoc:10;dates:12|Chop the date and chocolate.~Mix with the nuts.
s7|Eggs and an orange|Snack|10|1|egg:100;orange:131|Boil the eggs 9 minutes, then cool and peel.~Eat with the orange.
s8|Rice cakes with almond butter|Snack|2|1|ricecake:18;almondbutter:16;banana:60|Spread the almond butter over the rice cakes.~Top with the sliced banana.
s9|Edamame bowl|Snack|5|1|edamame:150|Steam or microwave the edamame.~Season with flaky salt.
k1|Post workout recovery shake|Shake|3|1|whey:30;banana:118;milk2:300;oats:20|Blend everything with ice until smooth.~Drink within an hour of training.
k2|Chocolate peanut butter shake|Shake|3|1|whey:30;cocoa:8;pb:16;banana:80;almondmilk:300|Blend everything with ice until smooth.
k3|Berry blast shake|Shake|3|1|whey:30;berries:150;yogurt0:100;almondmilk:240|Blend everything until smooth.
k4|Green machine shake|Shake|3|1|plantpro:33;spinach:40;banana:118;mango:80;almondmilk:300;chia:8|Blend everything until smooth.
k5|Mass builder shake|Shake|3|1|whey:45;oats:60;banana:118;pb:24;milkw:350|Blend everything until smooth.~Built for hard gainers. Sip it over ten minutes.
`,

/* Starter list with no brands and no links. Add your products and shop links in the coach view. */
SUPPS: [
  { id: 'sp-whey', t: 'Whey protein isolate', cat: 'Protein', goals: ['fatloss', 'muscle', 'recomp', 'performance'], why: 'The easiest way to hit your protein target on days food falls short.', how: 'One scoop after training, or with any meal that is light on protein.', url: '' },
  { id: 'sp-plant', t: 'Plant protein', cat: 'Protein', goals: [], why: 'The dairy free and vegan way to close a protein gap.', how: 'One scoop after training, or with any meal that is light on protein.', url: '' },
  { id: 'sp-creatine', t: 'Creatine monohydrate', cat: 'Performance', goals: ['muscle', 'recomp', 'performance'], why: 'The most researched supplement for strength and power.', how: '3 to 5 g a day, at any time. Take it every day, training or not.', url: '' },
  { id: 'sp-electro', t: 'Electrolytes', cat: 'Hydration', goals: ['performance', 'fatloss'], why: 'Replaces the sodium you sweat out in long or hot sessions.', how: 'One serving in water during sessions that run over an hour.', url: '' },
  { id: 'sp-omega', t: 'Omega 3 fish oil', cat: 'Health', goals: [], why: 'For Legends who rarely eat oily fish like salmon.', how: 'With a meal, as the label directs.', url: '' },
  { id: 'sp-d3', t: 'Vitamin D3', cat: 'Health', goals: [], why: 'For Legends who get little sun. Ask your doctor to check your level.', how: 'As the label or your doctor directs.', url: '' },
  { id: 'sp-mag', t: 'Magnesium glycinate', cat: 'Recovery', goals: [], why: 'A common part of an evening wind down routine.', how: 'In the evening, as the label directs.', url: '' }
]
};
