// Built-in exercise library, routine templates and starter foods.

const ex = (id, name, muscle, equip, staple = false) => ({ id, name, muscle, equip, staple });

export const EXERCISES = [
  // Chest
  ex('bench', 'Bench Press', 'chest', 'Barbell', true),
  ex('incline-bench', 'Incline Bench Press', 'chest', 'Barbell'),
  ex('db-bench', 'Dumbbell Bench Press', 'chest', 'Dumbbell'),
  ex('incline-db', 'Incline Dumbbell Press', 'chest', 'Dumbbell', true),
  ex('chest-press', 'Machine Chest Press', 'chest', 'Machine'),
  ex('cable-fly', 'Cable Fly', 'chest', 'Cable'),
  ex('pec-deck', 'Pec Deck', 'chest', 'Machine'),
  ex('pushup', 'Push-Up', 'chest', 'Bodyweight'),
  ex('dip', 'Dip', 'chest', 'Bodyweight'),
  // Back
  ex('deadlift', 'Deadlift', 'back', 'Barbell'),
  ex('pullup', 'Pull-Up', 'back', 'Bodyweight'),
  ex('chinup', 'Chin-Up', 'back', 'Bodyweight'),
  ex('lat-pulldown', 'Lat Pulldown', 'back', 'Cable', true),
  ex('bb-row', 'Barbell Row', 'back', 'Barbell', true),
  ex('db-row', 'Dumbbell Row', 'back', 'Dumbbell'),
  ex('cable-row', 'Seated Cable Row', 'back', 'Cable'),
  ex('tbar-row', 'T-Bar Row', 'back', 'Barbell'),
  ex('machine-row', 'Machine Row', 'back', 'Machine'),
  ex('face-pull', 'Face Pull', 'back', 'Cable'),
  ex('pullover', 'Cable Pullover', 'back', 'Cable'),
  ex('back-ext', 'Back Extension', 'back', 'Bodyweight'),
  // Shoulders
  ex('ohp', 'Overhead Press', 'shoulders', 'Barbell', true),
  ex('db-press', 'Dumbbell Shoulder Press', 'shoulders', 'Dumbbell'),
  ex('machine-press', 'Machine Shoulder Press', 'shoulders', 'Machine'),
  ex('lat-raise', 'Lateral Raise', 'shoulders', 'Dumbbell', true),
  ex('cable-lat-raise', 'Cable Lateral Raise', 'shoulders', 'Cable'),
  ex('rear-fly', 'Rear Delt Fly', 'shoulders', 'Dumbbell'),
  ex('reverse-pec', 'Reverse Pec Deck', 'shoulders', 'Machine'),
  ex('shrug', 'Shrug', 'shoulders', 'Dumbbell'),
  ex('upright-row', 'Upright Row', 'shoulders', 'Barbell'),
  // Biceps
  ex('bb-curl', 'Barbell Curl', 'biceps', 'Barbell', true),
  ex('db-curl', 'Dumbbell Curl', 'biceps', 'Dumbbell'),
  ex('hammer-curl', 'Hammer Curl', 'biceps', 'Dumbbell'),
  ex('incline-curl', 'Incline Dumbbell Curl', 'biceps', 'Dumbbell'),
  ex('preacher-curl', 'Preacher Curl', 'biceps', 'Machine'),
  ex('cable-curl', 'Cable Curl', 'biceps', 'Cable'),
  // Triceps
  ex('pushdown', 'Triceps Pushdown', 'triceps', 'Cable', true),
  ex('oh-ext', 'Overhead Triceps Extension', 'triceps', 'Cable'),
  ex('skullcrusher', 'Skullcrusher', 'triceps', 'Barbell'),
  ex('cg-bench', 'Close-Grip Bench Press', 'triceps', 'Barbell'),
  ex('kickback', 'Triceps Kickback', 'triceps', 'Dumbbell'),
  // Quads
  ex('squat', 'Squat', 'quads', 'Barbell', true),
  ex('front-squat', 'Front Squat', 'quads', 'Barbell'),
  ex('leg-press', 'Leg Press', 'quads', 'Machine', true),
  ex('hack-squat', 'Hack Squat', 'quads', 'Machine'),
  ex('leg-ext', 'Leg Extension', 'quads', 'Machine'),
  ex('split-squat', 'Bulgarian Split Squat', 'quads', 'Dumbbell'),
  ex('lunge', 'Walking Lunge', 'quads', 'Dumbbell'),
  ex('goblet', 'Goblet Squat', 'quads', 'Dumbbell'),
  // Hamstrings
  ex('rdl', 'Romanian Deadlift', 'hamstrings', 'Barbell', true),
  ex('leg-curl', 'Lying Leg Curl', 'hamstrings', 'Machine'),
  ex('seated-curl', 'Seated Leg Curl', 'hamstrings', 'Machine'),
  ex('good-morning', 'Good Morning', 'hamstrings', 'Barbell'),
  // Glutes
  ex('hip-thrust', 'Hip Thrust', 'glutes', 'Barbell', true),
  ex('glute-bridge', 'Glute Bridge', 'glutes', 'Bodyweight'),
  ex('cable-kickback', 'Cable Glute Kickback', 'glutes', 'Cable'),
  ex('abduction', 'Hip Abduction', 'glutes', 'Machine'),
  // Calves
  ex('calf-raise', 'Standing Calf Raise', 'calves', 'Machine', true),
  ex('seated-calf', 'Seated Calf Raise', 'calves', 'Machine'),
  // Core
  ex('plank', 'Plank', 'core', 'Bodyweight'),
  ex('crunch', 'Cable Crunch', 'core', 'Cable', true),
  ex('leg-raise', 'Hanging Leg Raise', 'core', 'Bodyweight', true),
  ex('ab-wheel', 'Ab Wheel Rollout', 'core', 'Bodyweight'),
  ex('russian-twist', 'Russian Twist', 'core', 'Bodyweight'),
  ex('situp', 'Sit-Up', 'core', 'Bodyweight'),
];

export const MUSCLES = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'core'];

// Broader groups, used by the smart workout builder.
export const GROUPS = {
  Chest: ['chest'],
  Back: ['back'],
  Shoulders: ['shoulders'],
  Arms: ['biceps', 'triceps'],
  Legs: ['quads', 'hamstrings', 'glutes', 'calves'],
  Core: ['core'],
};

const it = (exId, sets = 3, reps = '8-12') => ({ exId, sets, reps });

export const TEMPLATES = [
  { name: 'Push', note: 'Chest, shoulders, triceps', items: [it('bench', 4, '6-8'), it('incline-db'), it('ohp', 3, '6-10'), it('lat-raise', 3, '12-15'), it('pushdown', 3, '10-15')] },
  { name: 'Pull', note: 'Back, biceps', items: [it('lat-pulldown', 4), it('bb-row', 4, '6-10'), it('cable-row'), it('face-pull', 3, '12-15'), it('bb-curl', 3, '10-12')] },
  { name: 'Legs', note: 'Quads, hamstrings, calves', items: [it('squat', 4, '5-8'), it('rdl', 3, '8-10'), it('leg-press', 3, '10-12'), it('leg-curl', 3, '10-15'), it('calf-raise', 4, '10-15')] },
  { name: 'Upper Body', note: 'All upper muscles', items: [it('bench', 3, '6-8'), it('bb-row', 3, '6-10'), it('db-press'), it('lat-pulldown'), it('db-curl', 2, '10-12'), it('pushdown', 2, '10-12')] },
  { name: 'Lower Body', note: 'Legs and core', items: [it('squat', 3, '5-8'), it('rdl', 3, '8-10'), it('split-squat', 3, '8-10'), it('leg-ext', 3, '12-15'), it('calf-raise', 3, '10-15'), it('leg-raise', 3, '10-15')] },
  { name: 'Full Body', note: 'Everything in one session', items: [it('squat', 3, '5-8'), it('bench', 3, '6-8'), it('lat-pulldown'), it('rdl', 3, '8-10'), it('lat-raise', 2, '12-15'), it('crunch', 2, '12-15')] },
];

const food = (name, serving, kcal, p, c, f) => ({ id: 'lib:' + name, name, serving, kcal, p, c, f });

export const FOODS = [
  food('Chicken breast, cooked', '100 g', 165, 31, 0, 3.6),
  food('Chicken thigh, cooked', '100 g', 209, 26, 0, 10.9),
  food('Egg, whole', '1 large', 72, 6.3, 0.4, 4.8),
  food('Egg white', '1 large', 17, 3.6, 0.2, 0.1),
  food('Salmon, cooked', '100 g', 206, 22, 0, 12),
  food('Tuna, canned in water', '100 g', 116, 26, 0, 1),
  food('Lean beef mince, cooked', '100 g', 217, 26, 0, 12),
  food('Paneer', '100 g', 296, 18, 4, 23),
  food('Tofu, firm', '100 g', 144, 17, 3, 9),
  food('Lentils (dal), cooked', '1 cup', 230, 18, 40, 0.8),
  food('Chickpeas, cooked', '1 cup', 269, 14.5, 45, 4.2),
  food('Kidney beans, cooked', '1 cup', 225, 15, 40, 0.9),
  food('Greek yogurt, plain', '170 g', 100, 17, 6, 0.7),
  food('Yogurt (curd), plain', '1 cup', 149, 8.5, 11.4, 8),
  food('Milk, whole', '1 cup', 149, 7.7, 11.7, 8),
  food('Milk, skimmed', '1 cup', 83, 8.3, 12.2, 0.2),
  food('Whey protein', '1 scoop (30 g)', 120, 24, 3, 1.5),
  food('Cheddar cheese', '30 g', 121, 7, 0.4, 10),
  food('White rice, cooked', '1 cup', 205, 4.3, 45, 0.4),
  food('Brown rice, cooked', '1 cup', 216, 5, 45, 1.8),
  food('Roti / chapati', '1 medium', 104, 3, 18, 2.5),
  food('Naan', '1 piece', 262, 8.7, 45, 5.1),
  food('Bread, whole wheat', '1 slice', 81, 4, 13.8, 1.1),
  food('Bread, white', '1 slice', 75, 2.6, 14, 1),
  food('Oats, dry', '40 g', 152, 5.3, 27, 2.6),
  food('Pasta, cooked', '1 cup', 221, 8.1, 43, 1.3),
  food('Potato, boiled', '100 g', 87, 1.9, 20, 0.1),
  food('Sweet potato, baked', '100 g', 90, 2, 21, 0.2),
  food('Banana', '1 medium', 105, 1.3, 27, 0.4),
  food('Apple', '1 medium', 95, 0.5, 25, 0.3),
  food('Orange', '1 medium', 62, 1.2, 15.4, 0.2),
  food('Mango', '1 cup', 99, 1.4, 25, 0.6),
  food('Dates', '2 pieces', 133, 0.9, 36, 0.1),
  food('Blueberries', '1 cup', 84, 1.1, 21, 0.5),
  food('Broccoli, cooked', '1 cup', 55, 3.7, 11, 0.6),
  food('Spinach, cooked', '1 cup', 41, 5.3, 6.8, 0.5),
  food('Mixed salad', '1 bowl', 35, 2, 7, 0.3),
  food('Avocado', '1/2 fruit', 160, 2, 8.5, 14.7),
  food('Almonds', '28 g', 164, 6, 6.1, 14.2),
  food('Peanuts', '28 g', 161, 7.3, 4.6, 14),
  food('Peanut butter', '1 tbsp', 94, 4, 3.2, 8),
  food('Olive oil', '1 tbsp', 119, 0, 0, 13.5),
  food('Ghee', '1 tsp', 45, 0, 0, 5),
  food('Butter', '1 tsp', 34, 0, 0, 3.8),
  food('Honey', '1 tbsp', 64, 0.1, 17.3, 0),
  food('Sugar', '1 tsp', 16, 0, 4.2, 0),
  food('Black coffee', '1 cup', 2, 0.3, 0, 0),
  food('Tea with milk', '1 cup', 60, 2, 8, 2),
  food('Orange juice', '1 cup', 112, 1.7, 26, 0.5),
  food('Protein bar', '1 bar', 200, 20, 22, 7),
  food('Dark chocolate', '30 g', 170, 2.2, 13, 12),
  food('Pizza, cheese', '1 slice', 285, 12, 36, 10),
  food('Burger, beef', '1 burger', 354, 20, 29, 17),
  food('French fries', 'medium', 365, 4, 48, 17),
  food('Biryani, chicken', '1 cup', 290, 14, 36, 9.5),
];
