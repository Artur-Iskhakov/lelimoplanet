// Lessons taught by Professor Dr. Molly in the Lab. One lesson per level for every topic.
// Language: simple English. Cadet = about Grade 3 (IB PYP / UK Year 3–4).
import { NEURO_TOPIC } from './neuro';
import type { TopicDef, TopicId } from './types';

export const TOPICS: TopicDef[] = [
  {
    id: 'power', branch: 'energy', icon: '⚡', title: 'Electric Power',
    blurb: 'How solar panels power machines.',
    lesson: [
      {
        concept: 'Electricity is energy that travels through wires. A solar panel turns sunlight into electricity. Every machine needs some power to work. If the panels make LESS power than the machines need, some machines stop.',
        formula: '\\text{power made} = \\text{panels} \\times \\text{power of one panel}',
        parts: [{ sym: 'panels', means: 'how many solar panels you have' }, { sym: 'power of one panel', means: 'how much one panel makes', unit: 'units' }],
        sim: 'circuit', simParams: { perPanel: 3, need: 2, machines: 4 },
        simCaption: 'Add panels with the slider. Each panel makes 3 units, each machine needs 2. When do all the lights turn green?',
        realLife: 'Houses with solar panels on the roof, calculators, the International Space Station. On Leo Planet: one Solar Panel gives 900 W, an Oxygen Generator needs 200 W — so one panel runs 4 of them.',
      },
      {
        concept: 'Power is measured in watts (W). It depends on the voltage (how hard the electricity pushes) and the current (how much electricity flows). Energy is power used for some time, measured in watt-hours (Wh).',
        formula: 'P = V \\times I \\qquad E = P \\times t',
        parts: [{ sym: 'P', means: 'power', unit: 'W' }, { sym: 'V', means: 'voltage', unit: 'V (volts)' }, { sym: 'I', means: 'current', unit: 'A' }, { sym: 'E', means: 'energy', unit: 'Wh' }, { sym: 't', means: 'time', unit: 'h' }],
        sim: 'circuit', simParams: { perPanel: 200, need: 150, machines: 5 },
        simCaption: 'Each panel gives 200 W, each machine needs 150 W. Find the smallest number of panels.',
        realLife: 'The label on a phone charger (5 V × 2 A = 10 W). Your electricity bill counts kilowatt-hours. On Leo Planet the ⚡ power planner (build mode) adds up the watts of your base for you to check.',
      },
      {
        concept: 'At night solar panels make nothing, so a battery must store enough energy during the day. Panels never turn all sunlight into electricity: the part they keep is the efficiency.',
        formula: 'E = P \\cdot t \\qquad P_{panel} = \\eta \\cdot P_{sun} \\qquad n = \\left\\lceil \\frac{P_{need}}{P_{panel}} \\right\\rceil',
        parts: [{ sym: 'η', means: 'efficiency (part of sunlight turned into electricity)' }, { sym: 'P_sun', means: 'sunlight power falling on one panel', unit: 'W' }, { sym: '⌈ ⌉', means: 'round UP to a whole number' }],
        sim: 'circuit', simParams: { perPanel: 180, need: 250, machines: 6 },
        simCaption: 'Find how many 180 W panels run six 250 W machines.',
        realLife: 'Mars rovers sleep at night to save battery; electric cars plan charging by energy (kWh). On Leo Planet a Battery near a panel gives 600 W at night.',
      },
    ],
  },
  {
    id: 'oxygen', branch: 'chemistry', icon: '🫧', title: 'Making Oxygen',
    blurb: 'Split water into hydrogen and oxygen.',
    lesson: [
      {
        concept: 'Everything is made of tiny atoms. Water is H₂O: every water molecule has 2 hydrogen atoms (H) and 1 oxygen atom (O). With electricity we can split water into hydrogen gas and oxygen gas. That is how the Oxygen Generator makes air to breathe!',
        formula: '\\text{water} \\xrightarrow{\\text{electricity}} \\text{hydrogen} + \\text{oxygen}',
        parts: [{ sym: 'H', means: 'a hydrogen atom' }, { sym: 'O', means: 'an oxygen atom' }, { sym: 'H₂O', means: 'water: 2 H + 1 O' }],
        sim: 'molecules', simParams: { water: 2 },
        simCaption: 'Split the water molecules. Count the atoms before and after — are any lost?',
        realLife: 'Astronauts on the space station get oxygen this way.',
      },
      {
        concept: 'In a chemical reaction atoms are never lost and never made — they only change partners. So each kind of atom must have the same number on both sides. We balance the equation with big numbers in front of the molecules.',
        formula: '\\ce{2H2O -> 2H2 + O2}',
        parts: [{ sym: 'big number (2H₂O)', means: 'how many molecules' }, { sym: 'small number (H₂)', means: 'how many atoms in one molecule' }],
        sim: 'molecules', simParams: { water: 4 },
        simCaption: 'Split 4 water molecules. How many H₂ and O₂ molecules do you get?',
        realLife: 'Hydrogen cars, rocket fuel, cleaning water.',
      },
      {
        concept: 'Chemists count molecules in moles. The molar mass tells how many grams one mole weighs: H = 1 g/mol, O = 16 g/mol. Mass is conserved: the mass of the water equals the mass of the gases made from it.',
        formula: '\\ce{2H2O -> 2H2 + O2}\\qquad m = n \\cdot M',
        parts: [{ sym: 'n', means: 'amount of substance', unit: 'mol' }, { sym: 'M', means: 'molar mass', unit: 'g/mol' }, { sym: 'm', means: 'mass', unit: 'g' }],
        sim: 'molecules', simParams: { water: 6 },
        simCaption: '36 g of water (2 mol) gives 4 g of hydrogen and 32 g of oxygen.',
        realLife: 'Factories make tonnes of hydrogen this way; medicine doses are calculated in moles.',
      },
    ],
  },
  {
    id: 'plants', branch: 'life', icon: '🌱', title: 'How Plants Grow',
    blurb: 'Light, water and air make plant food.',
    lesson: [
      {
        concept: 'Plants make their own food! They use sunlight, water and carbon dioxide (CO₂) from the air, and they give out oxygen. This is called photosynthesis. A plant grows only as fast as the thing it has LEAST of.',
        formula: '\\text{growth} = \\text{the smallest of (light, water, CO}_2)',
        parts: [{ sym: 'light', means: 'sunlight or lamps' }, { sym: 'water', means: 'from the roots' }, { sym: 'CO₂', means: 'carbon dioxide gas from the air' }],
        sim: 'growth', simParams: { light: 6, water: 3, co2: 8 },
        simCaption: 'Move the sliders. Which one makes the plant grow faster right now?',
        realLife: 'Greenhouses use lamps and extra CO₂ to grow vegetables in winter. On Leo Planet your Greenhouse grows faster with a Water Pump and a Habitat Dome nearby — but only when ALL three needs are met.',
      },
      {
        concept: 'Photosynthesis is a chemical reaction. The starting materials (reactants) are carbon dioxide and water. Light gives the energy. The products are glucose (sugar, the plant food) and oxygen.',
        formula: '\\text{carbon dioxide} + \\text{water} \\xrightarrow{\\text{light}} \\text{glucose} + \\text{oxygen}',
        parts: [{ sym: 'reactants', means: 'what goes in' }, { sym: 'products', means: 'what comes out' }, { sym: 'glucose', means: 'C₆H₁₂O₆, a sugar' }],
        sim: 'growth', simParams: { light: 9, water: 5, co2: 4 },
        simCaption: 'The slowest factor is called the limiting factor. Find it.',
        realLife: 'Almost all the oxygen we breathe comes from plants and sea algae.',
      },
      {
        concept: 'The balanced equation shows that 6 molecules of CO₂ and 6 of water make 1 glucose and 6 oxygen molecules. Every atom is counted on both sides.',
        formula: '\\ce{6CO2 + 6H2O ->[light] C6H12O6 + 6O2}',
        parts: [{ sym: 'C₆H₁₂O₆', means: 'glucose: 6 C, 12 H, 6 O' }, { sym: 'limiting factor', means: 'the input that holds growth back' }],
        sim: 'growth', simParams: { light: 7, water: 9, co2: 5 },
        simCaption: 'Raise only the limiting factor and watch the growth rate.',
        realLife: 'Farmers and space agencies (NASA Veggie on the ISS) tune light and CO₂ to grow more food.',
      },
    ],
  },
  {
    id: 'heat', branch: 'physics', icon: '🔥', title: 'Heat & Melting',
    blurb: 'Melt ice into water for the colony.',
    lesson: [
      {
        concept: 'Temperature tells how hot or cold something is. We measure it in degrees Celsius (°C). Water freezes into ice at 0 °C and boils at 100 °C. Below zero the numbers are negative: −5 °C is colder than 0 °C. To melt ice we warm it up to 0 °C first.',
        formula: '\\text{degrees to add} = 0 - (\\text{start temperature})',
        parts: [{ sym: '°C', means: 'degrees Celsius' }, { sym: '−', means: 'below zero (colder)' }],
        sim: 'thermo', simParams: { start: -6, mass: 1 },
        simCaption: 'Warm the ice with the heater: each step of heat warms it by 1 °C. At what temperature does it stop getting warmer and start to melt?',
        realLife: 'Weather forecasts, cooking, why roads get salt in winter.',
      },
      {
        concept: 'Heat is energy. To warm something up you need more energy if it is heavier, if you warm it more, and it also depends on the material (specific heat capacity c). Water needs 4.2 kJ to warm 1 kg by 1 °C; ice needs 2.1 kJ.',
        formula: 'Q = m \\times c \\times \\Delta T',
        parts: [{ sym: 'Q', means: 'heat energy', unit: 'kJ' }, { sym: 'm', means: 'mass', unit: 'kg' }, { sym: 'c', means: 'specific heat capacity', unit: 'kJ/(kg·°C)' }, { sym: 'ΔT', means: 'temperature change', unit: '°C' }],
        sim: 'thermo', simParams: { start: -10, mass: 2, energy: 1 },
        simCaption: 'Warm 2 kg of ice from −10 °C to 0 °C. How much energy does it take?',
        realLife: 'Kettles, car radiators, why the sea stays warm in autumn.',
      },
      {
        concept: 'At 0 °C ice needs a lot more energy just to melt — the temperature stays at 0 °C until all the ice is water. This hidden energy is the latent heat of melting: 334 kJ for every kg of ice.',
        formula: 'Q = m\\,c_{ice}\\,\\Delta T + m\\,L_f',
        parts: [{ sym: 'c_ice', means: '2.1 kJ/(kg·°C)' }, { sym: 'L_f', means: 'latent heat of melting, 334 kJ/kg' }],
        sim: 'thermo', simParams: { start: -10, mass: 1, energy: 1, melt: 1 },
        simCaption: 'Watch the temperature stop at 0 °C while the ice melts. Only when all the ice is water does it get warmer again.',
        realLife: 'Ice packs keep food cold for hours; glaciers melt slowly in spring.',
      },
    ],
  },
  {
    id: 'area', branch: 'engineering', icon: '📐', title: 'Area & Volume',
    blurb: 'Plan floors and domes for colonists.',
    lesson: [
      {
        concept: 'Area is how much flat space something covers. We can count the squares! A floor 4 squares long and 3 squares wide has 4 × 3 = 12 squares. Multiplying is a fast way of counting.',
        formula: '\\text{area} = \\text{length} \\times \\text{width}',
        parts: [{ sym: 'length', means: 'how many squares along' }, { sym: 'width', means: 'how many squares across' }],
        sim: 'area', simParams: { length: 4, width: 3 },
        simCaption: 'Change the length and width. How many squares fit inside?',
        realLife: 'Carpets, gardens, football pitches, game maps.',
      },
      {
        concept: 'Area is measured in square metres (m²). For a circle use π (about 3.14). Volume is the space inside a 3D shape, in cubic metres (m³): for a box multiply length × width × height.',
        formula: 'A_{rect} = l\\,w \\qquad A_{circle} = \\pi r^2 \\qquad V_{box} = l\\,w\\,h',
        parts: [{ sym: 'r', means: 'radius (centre to edge)', unit: 'm' }, { sym: 'π', means: 'about 3.14' }, { sym: 'h', means: 'height', unit: 'm' }],
        sim: 'area', simParams: { length: 6, width: 4 },
        simCaption: 'A habitat floor 6 m × 4 m. Change it and watch the area.',
        realLife: 'Builders order paint by m² and concrete by m³.',
      },
      {
        concept: 'A dome is half of a sphere. Its volume is two thirds of π r³. Every colonist needs a certain volume of air, so the dome size decides how many people can live inside.',
        formula: 'V_{dome} = \\tfrac{2}{3}\\pi r^3 \\qquad N = \\left\\lfloor \\frac{V}{V_{person}} \\right\\rfloor',
        parts: [{ sym: 'r³', means: 'r × r × r' }, { sym: '⌊ ⌋', means: 'round DOWN (no half people!)' }],
        sim: 'area', simParams: { dome: 1, need: 600 },
        simCaption: 'Change the radius of the dome. Bigger radius → much bigger volume (it grows with r³).',
        realLife: 'Igloos, planetariums, the domes planned for Moon and Mars bases.',
      },
    ],
  },
  {
    id: 'motion', branch: 'physics', icon: '🎯', title: 'Aim & Motion',
    blurb: 'Angles, speed and the path of a shot.',
    lesson: [
      {
        concept: 'An angle measures a turn. A full turn is 360°. Half a turn is 180°. A quarter turn is 90° — a right angle, like the corner of a book.',
        formula: '\\text{quarter turn} = 90^\\circ \\quad \\text{half turn} = 180^\\circ \\quad \\text{full turn} = 360^\\circ',
        parts: [{ sym: '°', means: 'degrees' }],
        sim: 'turret', simParams: { target: 90 },
        simCaption: 'Turn the turret to face the bot.',
        realLife: 'Clocks, skateboard tricks (a "180" is a half turn), compasses.',
      },
      {
        concept: 'Speed tells how far something goes in one second. If you know two of distance, speed and time, you can find the third.',
        formula: 'd = v \\times t \\qquad t = \\frac{d}{v} \\qquad v = \\frac{d}{t}',
        parts: [{ sym: 'd', means: 'distance', unit: 'm' }, { sym: 'v', means: 'speed', unit: 'm/s' }, { sym: 't', means: 'time', unit: 's' }],
        sim: 'bolt', simParams: { distance: 40, speed: 10 },
        simCaption: 'Change the speed of the laser bolt and see how long it takes.',
        realLife: 'Sat-navs, sports timing, the speed of sound and light.',
      },
      {
        concept: 'A shot flies in a curve (a parabola) because gravity pulls it down. On flat ground the distance it lands at (the range) depends on the launch speed and angle. 45° goes furthest, and two angles that add up to 90° land at the same spot.',
        formula: 'R = \\frac{v^2 \\sin(2\\theta)}{g}',
        parts: [{ sym: 'R', means: 'range', unit: 'm' }, { sym: 'v', means: 'launch speed', unit: 'm/s' }, { sym: 'θ', means: 'launch angle' }, { sym: 'g', means: 'gravity (Earth 9.8; our practice moon 5)', unit: 'm/s²' }],
        sim: 'cannon', simParams: { speed: 20, g: 5, target: 60 },
        simCaption: 'Change the angle. Which two angles hit the same target?',
        realLife: 'Basketball shots, water fountains, space launches.',
      },
    ],
  },
  {
    id: 'teams', branch: 'mind', icon: '🤝', title: 'Teamwork & Strategy',
    blurb: 'Game theory: when helping the team helps you.',
    lesson: [
      {
        concept: 'Some jobs are too big for one scout. If everyone puts in a little, the bonus makes the whole team richer. But each scout is tempted to keep their coins and let the others pay — a "free rider". If EVERYBODY does that, nobody gets the bonus. This puzzle is called a public good.',
        formula: '\\text{each gets back} = \\frac{\\text{all coins put in} \\times 2}{\\text{number of scouts}}',
        parts: [{ sym: 'all coins put in', means: 'what the whole team gives' }, { sym: '× 2', means: 'the team bonus in this practice game (the real Meteor Shield fund gives × 1.6)' }, { sym: 'number of scouts', means: 'everyone shares the prize equally — even those who gave nothing' }],
        sim: 'payoff', simParams: { players: 4, mult: 2, budget: 10, others: 4, step: 2 },
        simCaption: 'You have 10 coins. The other 3 scouts put in 4 each. Move the slider: how many do YOU put in? Watch what everyone has at the end.',
        realLife: 'A class collecting for a party, sharing a pizza, Wikipedia. On Leo Planet: the ☄️ Meteor Shield fund — every coin is worth more when everyone helps.',
      },
      {
        concept: 'Game theory studies choices where your result depends on what others choose. A payoff table lists every combination. A dominant strategy is best for you whatever the others do. In a public-goods game keeping your coins is dominant for each player — yet if all keep, all end up poorer than if all gave. That is a social dilemma.',
        formula: 'u_i = (b - c_i) + \\frac{m \\sum_j c_j}{N}',
        parts: [{ sym: 'u_i', means: 'your coins at the end' }, { sym: 'b', means: 'your budget' }, { sym: 'c_i', means: 'what you put in' }, { sym: 'm', means: 'the multiplier (bonus)' }, { sym: 'N', means: 'number of players' }, { sym: 'Σ c_j', means: 'everything everyone put in' }],
        sim: 'payoff', simParams: { players: 4, mult: 1.6, budget: 10, others: 5 },
        simCaption: 'Multiplier 1.6, 4 players. Each coin you give returns only 0.4 to you — but 1.6 to the team. Try 0 and 10.',
        realLife: 'Climate agreements, group projects, open-source software, clan alliances on Leo Planet.',
      },
      {
        concept: 'A Nash equilibrium is a set of choices where nobody can do better by changing only their own choice. In the stag hunt, "everyone hunts the stag" and "everyone hunts hares" are BOTH equilibria: the stag is better for all (Pareto-optimal) but needs trust. When the same game is played again and again, strategies like tit-for-tat (start friendly, then copy the other player\'s last move) build trust.',
        formula: '\\text{Nash: } u_i(s_i^*, s_{-i}^*) \\ge u_i(s_i, s_{-i}^*) \\text{ for every } s_i',
        parts: [{ sym: 's_i*', means: 'your equilibrium choice' }, { sym: 's_-i*', means: 'everyone else\'s choices' }, { sym: 'u_i', means: 'your payoff' }],
        sim: 'payoff', simParams: { players: 5, mult: 1.6, budget: 10, others: 10 },
        simCaption: 'Everyone else gives everything. Is giving 10 still your best reply? (No — that is the dilemma.)',
        realLife: 'Auctions, traffic, evolution of cooperation in animals. On Leo Planet the Meteor Overlord is a stag hunt: the big prize needs a team.',
      },
    ],
  },
  {
    id: 'triz', branch: 'mind', icon: '💡', title: "Inventor's Workshop (TRIZ)",
    blurb: 'Solve "impossible" problems with inventor\'s tricks.',
    lesson: [
      {
        concept: 'Inventors often meet a problem where two wishes fight: the Landing Pad must be BIG (ships land safely) and SMALL (room for the base). Most people choose "a bit of both" — a compromise — and nobody is happy. Inventors look for a TRICK that gives BOTH. A folding pad is big when a ship comes and small the rest of the time!',
        formula: '',
        parts: [{ sym: 'contradiction', means: 'two wishes that fight each other' }, { sym: 'compromise', means: 'a bit of both — not a real solution' }, { sym: 'trick', means: 'an idea that gives both wishes fully' }],
        sim: 'triz', simParams: { trick: 0 },
        simCaption: 'Move the slider. Can you find a pad size where BOTH bars are full? (You can\'t — that is a contradiction.)',
        realLife: 'A folding bike, a pop-up tent, a phone that is big (screen) and small (pocket) — it folds! On Leo Planet: Gates are walls that let your team through.',
      },
      {
        concept: 'TRIZ was invented by Genrich Altshuller, who studied thousands of patents and found that inventors use the same 40 tricks (principles) again and again: break it into parts, do it in advance, make it change, use feedback… A technical contradiction: when one feature gets better, another gets worse. Pick a principle that removes the fight.',
        formula: '\\text{improve } A \\Rightarrow B \\text{ gets worse} \\;\\to\\; \\text{principle} \\to A \\text{ and } B',
        parts: [{ sym: 'A', means: 'the feature you want to improve' }, { sym: 'B', means: 'the feature that gets worse' }, { sym: 'principle', means: 'one of the 40 inventive tricks' }],
        sim: 'triz', simParams: { trick: 1 },
        simCaption: 'Left: the compromise. Right: the inventor\'s trick (Dynamics — the pad folds out) gives 100% of both.',
        realLife: 'Multi-stage rockets (Segmentation), solar batteries charged by day (Prior action), turrets that check for friends (Feedback).',
      },
      {
        concept: 'A physical contradiction: one part must be X and not-X (big and small). Separate the two wishes: in TIME (big while landing, small otherwise), in SPACE (thick on the chest, thin at the knees), by CONDITION (the gate is open for your team, closed for monsters), or between PARTS and the WHOLE. Aim for the Ideal Final Result: the job gets done with nothing extra.',
        formula: '\\text{X and not-X} \\to \\text{separate in time / space / condition / parts}',
        parts: [{ sym: 'X and not-X', means: 'the physical contradiction' }, { sym: 'separation', means: 'where or when each wish can live' }, { sym: 'IFR', means: 'Ideal Final Result: all the good, none of the cost' }],
        sim: 'triz', simParams: { trick: 1 },
        simCaption: 'The folding pad separates the wishes in TIME: big while landing, small the rest of the day.',
        realLife: 'Engineers use TRIZ at Samsung, Intel and in space projects. On Leo Planet: Shield Generators protect the greenhouse only when needed.',
      },
    ],
  },
  NEURO_TOPIC,
];

export const TOPIC_BY_ID = Object.fromEntries(TOPICS.map(t => [t.id, t])) as Record<TopicId, TopicDef>;
export const isTopicId = (id: unknown): id is TopicId => typeof id === 'string' && Object.hasOwn(TOPIC_BY_ID, id);
