/**
 * All the words the app shows to explain itself. Plain data, no logic: edit the copy here.
 *
 * - `categories`: one per toolbox category (key = the category's internal name).
 * - `blocks`: one per block type. `what` = what it does, `example` = something to try,
 *   `goesWith` = block types that make good neighbours (clickable chips in the help drawer).
 * - `glossary`: shader words explained in kid-friendly language.
 * - `startSteps`, `tips`, `checklist`, `exampleBlurbs`: copy for onboarding and the help drawer.
 *
 * Recipes ("blocks that go together") are separate JSON files in src/recipes/.
 */

/** @type {Record<string, { title: string, emoji: string, blurb: string }>} */
export const categories = {
  Inputs: {
    title: "Sensors",
    emoji: "👁",
    blurb: "Ask the shader where the pixel is, what time it is, where your mouse is, or how loud the room is.",
  },
  Values: { title: "Numbers", emoji: "🔢", blurb: "Plain numbers, and little bundles of numbers called vectors." },
  Names: { title: "Memory", emoji: "🧠", blurb: "Give a value a name so you can use it again later." },
  Transforms: {
    title: "Bend space",
    emoji: "🌀",
    blurb: "Move, spin, stretch, tile or fold the picture before you draw on it.",
  },
  Warps: {
    title: "Warps",
    emoji: "🌊",
    blurb: "Squish, swirl and ripple the picture. Plug one into a shape's or pattern's position.",
  },
  Shapes: {
    title: "Shapes",
    emoji: "⭐",
    blurb: "Circles, stars, hearts and more, and ways to join them. Paint them with Effects.",
  },
  Patterns: {
    title: "Patterns",
    emoji: "🔳",
    blurb: "Stripes, dots, checkers and clouds. Each gives a number from 0 to 1 for every pixel.",
  },
  Math: { title: "Math", emoji: "➕", blurb: "Add, multiply, blend and squash numbers together." },
  Motion: { title: "Motion", emoji: "⏱", blurb: "Make numbers wiggle, pulse and jump around as time passes." },
  Color: { title: "Paint", emoji: "🎨", blurb: "Pick colors, cycle through rainbows and make gradients." },
  Effects: {
    title: "Effects",
    emoji: "✨",
    blurb: "Fill shapes with color, add glow, polish a color, and leave glowing trails behind moving things.",
  },
  Output: { title: "Launch", emoji: "🚀", blurb: "The finish line: whatever you plug in here is what you see." },
  Advanced: {
    title: "Lab",
    emoji: "🧪",
    blurb: "Type real GLSL code when blocks are not enough. Careful, it can break things!",
  },
};

/** @type {Record<string, { name: string, what: string, example: string, goesWith: string[] }>} */
export const blocks = {
  // --- Sensors ---
  in_uv: {
    name: "Screen position",
    what: "The spot on the screen the shader is painting right now. The middle is (0, 0).",
    example: "Plug it into a circle's position, or into a color to see the coordinates as colors.",
    goesWith: ["shape_circle", "tf_rotate", "math_length"],
  },
  in_pixel: {
    name: "Pixel number",
    what: "Which exact pixel is being painted, counted in real pixels instead of -1 to 1.",
    example: "Use it with the screen size block to work out how far across the screen you are.",
    goesWith: ["in_resolution", "math_op"],
  },
  in_time: {
    name: "Time",
    what: "A number that keeps growing: how many seconds the shader has been running.",
    example: "Plug it into a wave, a rotate angle or a palette and the picture starts to move.",
    goesWith: ["motion_wave", "tf_rotate", "color_palette"],
  },
  in_resolution: {
    name: "Screen size",
    what: "How wide and tall the picture is, in pixels.",
    example: "Divide the pixel number by it to get a position from 0 to 1.",
    goesWith: ["in_pixel", "math_op"],
  },
  in_mouse: {
    name: "Mouse position",
    what: "Where your mouse (or finger) is on the picture, in the same units as the screen position.",
    example: "Use the x and y of it to move a circle: the circle follows you!",
    goesWith: ["val_get", "tf_translate", "shape_circle"],
  },
  in_mouse_down: {
    name: "Mouse pressed",
    what: "1 while you hold the mouse button (or touch the picture), otherwise 0.",
    example: "Multiply a size by it so something only appears while you press.",
    goesWith: ["math_op", "math_mix", "in_mouse"],
  },

  in_sound: {
    name: "Sound loudness",
    what: "How loud it is right now, from 0 (quiet) to 1 (loud). Turn on the 🎤 button on the picture to use your microphone; until then a pretend demo beat plays.",
    example: "Plug it into a circle's radius and the circle swells with every sound.",
    goesWith: ["shape_circle", "math_op", "in_bass"],
  },
  in_bass: {
    name: "Bass (low sounds)",
    what: "How strong the deep sounds are, like drums and a rumbling floor: 0 to 1. Works with the microphone or the demo beat.",
    example: "Multiply it by a number and add it to a ring's radius so the ring thumps with the beat.",
    goesWith: ["shape_ring", "math_op", "in_sound"],
  },
  in_mid: {
    name: "Middle (voices)",
    what: "How strong the middle sounds are, like voices and guitars: 0 to 1. Works with the microphone or the demo beat.",
    example: "Plug it into a palette's t to change colors when somebody talks.",
    goesWith: ["color_palette", "tf_rotate", "in_treble"],
  },
  in_treble: {
    name: "Treble (high sounds)",
    what: "How strong the high sounds are, like whistles and hi-hats: 0 to 1. Works with the microphone or the demo beat.",
    example: "Use it for sparkles: make a small dot grow whenever you whistle.",
    goesWith: ["shape_circle", "math_op", "in_mid"],
  },

  // --- Numbers ---
  val_number: {
    name: "Number",
    what: "A plain number. Click it to get a slider.",
    example: "Plug a number into a radius, then drag the slider to make the circle bigger.",
    goesWith: ["shape_circle", "math_op", "tf_scale"],
  },
  val_vec2: {
    name: "Pair of numbers",
    what: "Two numbers stuck together, like an x and a y (a point on the screen).",
    example: "Try (0.3, 0.2) as the 'from' point of a line.",
    goesWith: ["shape_line", "val_get", "math_length"],
  },
  val_vec3: {
    name: "Three numbers",
    what: "Three numbers together. As a color they mean red, green and blue (0 to 1 each).",
    example: "(1, 0, 0) is pure red, (1, 1, 0) is yellow.",
    goesWith: ["out_final", "shape_fill", "math_mix"],
  },
  val_vec4: {
    name: "Four numbers",
    what: "Four numbers together: red, green, blue and see-through-ness (alpha).",
    example: "Plug it straight into the final color for full control.",
    goesWith: ["out_final", "val_get"],
  },
  val_get: {
    name: "Pick one number",
    what: "Takes one number (x, y, z or w) out of a bundle of numbers.",
    example: "Take the x of the mouse position and use it as a color brightness.",
    goesWith: ["in_mouse", "in_uv", "val_vec2"],
  },

  // --- Memory ---
  name_set: {
    name: "Remember",
    what: "Gives a value a name, like a sticky note. Put it inside Final color, under 'steps'.",
    example: "Remember 'size' once and use 'get size' in three places. Change it once, everything follows.",
    goesWith: ["name_get", "out_final", "val_number"],
  },
  name_get: {
    name: "Recall",
    what: "Uses a value you named earlier with a Remember block.",
    example: "Type the same name you used in Remember. Names are case sensitive.",
    goesWith: ["name_set", "shape_circle", "math_op"],
  },

  // --- Bend space ---
  tf_translate: {
    name: "Move",
    what: "Slides the picture sideways and up or down.",
    example: "Move by x = 0.3 and the shape slides to the right.",
    goesWith: ["shape_circle", "in_mouse", "val_get"],
  },
  tf_rotate: {
    name: "Rotate",
    what: "Spins the picture around the middle.",
    example: "Plug time into the angle and everything spins slowly.",
    goesWith: ["in_time", "shape_box", "tf_repeat"],
  },
  tf_scale: {
    name: "Zoom",
    what: "Makes the picture bigger (above 1) or smaller (below 1).",
    example: "Try 2 to double the size, or 0.5 for half.",
    goesWith: ["shape_circle", "motion_pulse", "tf_repeat"],
  },
  tf_repeat: {
    name: "Tile",
    what: "Copies the picture again and again in a grid, like wallpaper.",
    example: "Put a small circle inside a tile block: polka dots everywhere!",
    goesWith: ["shape_circle", "tf_rotate", "shape_fill"],
  },
  tf_mirror: {
    name: "Mirror",
    what: "Folds the picture so the left side copies the right and the top copies the bottom.",
    example: "Move a circle off-centre after mirroring and you get a pair.",
    goesWith: ["tf_translate", "shape_circle", "shape_box"],
  },
  tf_polar: {
    name: "Polar (angle and distance)",
    what: "Swaps the position for 'which angle' and 'how far from the middle'. Great for spirals and tunnels.",
    example: "Draw stripes after polar and you get rays or rings.",
    goesWith: ["tf_repeat", "color_palette", "math_fn1"],
  },
  tf_kaleidoscope: {
    name: "Kaleidoscope",
    what: "Folds the screen into mirrored slices, like looking through a kaleidoscope tube.",
    example: "Try 6 slices, then put a small shape inside.",
    goesWith: ["tf_translate", "shape_circle", "tf_rotate"],
  },

  // --- Shapes ---
  shape_circle: {
    name: "Circle",
    what: "A circle shape. It is not painted yet: plug it into fill, outline or glow.",
    example: "Circle (radius 0.4) into fill: a dot!",
    goesWith: ["shape_fill", "shape_outline", "shape_glow"],
  },
  shape_box: {
    name: "Box",
    what: "A rectangle shape. Set half of its width and half of its height.",
    example: "Half width 0.5 and half height 0.3 gives a wide box.",
    goesWith: ["shape_fill", "tf_rotate", "shape_outline"],
  },
  shape_ring: {
    name: "Ring",
    what: "A ring: a circle with a hole, with a thickness you choose.",
    example: "Radius 0.5 and thickness 0.05 makes a thin hoop.",
    goesWith: ["shape_fill", "shape_glow", "motion_pulse"],
  },
  shape_line: {
    name: "Line",
    what: "A straight line between two points, with a thickness.",
    example: "Leave the points alone for a line through the middle, then rotate it.",
    goesWith: ["shape_fill", "tf_rotate", "val_vec2"],
  },
  shape_union: {
    name: "Join shapes",
    what: "Combines two shapes into one: you get everything that is in either.",
    example: "Join two circles to make a snowman.",
    goesWith: ["shape_circle", "shape_fill", "shape_box"],
  },
  shape_subtract: {
    name: "Cut out",
    what: "Takes the second shape away from the first, like a cookie cutter.",
    example: "Cut a small circle out of a big circle to make a crescent moon.",
    goesWith: ["shape_circle", "tf_translate", "shape_fill"],
  },
  shape_intersect: {
    name: "Overlap",
    what: "Keeps only the part where two shapes cover each other.",
    example: "Overlap two circles to get a lens shape.",
    goesWith: ["shape_circle", "shape_fill", "tf_translate"],
  },
  shape_smooth_union: {
    name: "Gooey join",
    what: "Joins two shapes with a squishy blend, like drops of lava merging.",
    example: "Move one circle with time and watch the blobs stretch to each other.",
    goesWith: ["shape_circle", "in_time", "shape_fill"],
  },
  shape_fill: {
    name: "Fill",
    what: "Paints a shape with a solid color. The result is a color, ready for Final color.",
    example: "Plug a circle in, pick a color, and plug the fill into Final color.",
    goesWith: ["shape_circle", "color_picker", "out_final"],
  },
  shape_outline: {
    name: "Outline",
    what: "Paints only the edge of a shape.",
    example: "An outlined box with thickness 0.03 looks like a picture frame.",
    goesWith: ["shape_box", "shape_circle", "color_picker"],
  },
  shape_glow: {
    name: "Glow",
    what: "Paints a soft glowing halo that fades away from the shape.",
    example: "Add two glows together (with the plus block) for a neon sign.",
    goesWith: ["shape_circle", "math_op", "color_picker"],
  },

  shape_round_box: {
    name: "Rounded box",
    what: "A rectangle with soft round corners. Roundness says how round.",
    example: "Half width 0.5, half height 0.3 and roundness 0.15 makes a pill-shaped button.",
    goesWith: ["shape_fill", "shape_outline", "tf_rotate"],
  },
  shape_triangle: {
    name: "Triangle",
    what: "A triangle with its point at the top.",
    example: "Turn it with Rotate and time and it spins like a pizza slice.",
    goesWith: ["shape_fill", "tf_rotate", "in_time"],
  },
  shape_polygon: {
    name: "Polygon",
    what: "A shape with straight sides. You pick how many: 3 is a triangle, 6 a honeycomb.",
    example: "Set sides to 8 for a stop sign.",
    goesWith: ["shape_fill", "shape_outline", "motion_spin"],
  },
  shape_star: {
    name: "Star",
    what: "A star! Choose how many points it has and how deep the dents between them are.",
    example: "5 points and inner size 0.45 is a classic star. Try inner size 0.2 for a spiky one.",
    goesWith: ["shape_fill", "shape_glow", "tf_repeat"],
  },
  shape_heart: {
    name: "Heart",
    what: "A heart shape. It is not painted yet: plug it into fill.",
    example: "Fill a heart with pink, then scale it with a pulse to make it beat.",
    goesWith: ["shape_fill", "motion_pulse", "tf_scale"],
  },
  shape_moon: {
    name: "Moon",
    what: "A crescent moon: a circle with a bite taken out of one side.",
    example: "Make the bite bigger and the moon gets thinner.",
    goesWith: ["shape_fill", "tf_rotate", "shape_glow"],
  },
  shape_cross: {
    name: "Cross",
    what: "A plus sign. Choose how long the arms are and how thick.",
    example: "Rotate it by a quarter turn and it becomes an X.",
    goesWith: ["shape_fill", "tf_rotate", "shape_outline"],
  },

  // --- Patterns ---
  pat_stripes: {
    name: "Stripes",
    what: "Gives 1 on a stripe and 0 between stripes. Turn the angle to tilt them.",
    example: "Stripes with angle 0.8 as the amount of a mix between two colors: candy cane!",
    goesWith: ["math_mix", "color_picker", "warp_swirl"],
  },
  pat_checker: {
    name: "Checker",
    what: "A chess board: 0 and 1 in squares.",
    example: "Use it as the amount of a mix between two colors for a checkered floor.",
    goesWith: ["math_mix", "warp_twist", "tf_rotate"],
  },
  pat_dots: {
    name: "Polka dots",
    what: "A grid of round dots: 1 inside a dot, 0 outside.",
    example: "Make the dot size smaller for tiny dots, bigger for fat ones.",
    goesWith: ["math_mix", "color_picker", "tf_rotate"],
  },
  pat_grid: {
    name: "Grid lines",
    what: "Thin lines in a grid: 1 on a line, 0 between them.",
    example: "Multiply by a color and add a glow for a neon city street.",
    goesWith: ["math_op", "color_picker", "warp_bulge"],
  },
  pat_waves: {
    name: "Waves",
    what: "Wobbly lines that slowly slide, like water. 0 to 1.",
    example: "Use it as the amount of a palette for flowing colors.",
    goesWith: ["color_palette", "math_mix", "pat_noise"],
  },
  pat_noise: {
    name: "Noise",
    what: "A smooth random landscape of bumps. Nearby spots get nearby numbers.",
    example: "Use it as the amount of a palette. Move the position with time to make it drift.",
    goesWith: ["color_palette", "tf_translate", "in_time"],
  },
  pat_fbm: {
    name: "Cloudy noise",
    what: "Noise with extra layers of smaller bumps on top: looks like clouds or smoke.",
    example: "Layers 4 looks fluffy. Layers 1 is just plain noise.",
    goesWith: ["color_palette", "math_smoothstep", "tf_translate"],
  },
  pat_cells: {
    name: "Cells",
    what: "Wandering dots; every pixel gets its distance to the nearest dot. Looks like bubbles or cells.",
    example: "Use smoothstep on it to turn the cells into glowing blobs.",
    goesWith: ["math_smoothstep", "color_palette", "shape_glow"],
  },
  pat_random_tile: {
    name: "Random per tile",
    what: "Cuts the screen into tiles and gives each tile its own random number between 0 and 1.",
    example: "Plug it into a color-from-hue block: every tile gets its own color.",
    goesWith: ["color_hsv", "motion_tick", "math_mix"],
  },

  // --- Warps ---
  warp_twist: {
    name: "Twist",
    what: "Turns the picture more and more the further it is from the middle.",
    example: "Twist a checker pattern for a funky floor.",
    goesWith: ["pat_checker", "pat_stripes", "motion_wave"],
  },
  warp_swirl: {
    name: "Swirl",
    what: "Whirls the picture round, strongest in the middle, like water going down a drain.",
    example: "Swirl some stripes and watch them spiral.",
    goesWith: ["pat_stripes", "motion_wave", "tf_rotate"],
  },
  warp_ripple: {
    name: "Ripple",
    what: "Waves roll out from the middle and push the picture around, like a drop in a pond.",
    example: "Ripple a grid of lines and it looks like water.",
    goesWith: ["pat_grid", "tf_repeat", "shape_ring"],
  },
  warp_bulge: {
    name: "Bulge",
    what: "Puffs the middle of the picture out like a fisheye lens. Negative numbers pinch it in.",
    example: "Bulge a grid and it looks like a ball.",
    goesWith: ["pat_grid", "pat_checker", "motion_wave"],
  },
  warp_pixelate: {
    name: "Pixelate",
    what: "Snaps the picture into big square pixels, like an old video game.",
    example: "Pixelate the screen position, then draw a circle on it: a blocky circle!",
    goesWith: ["shape_circle", "pat_noise", "in_uv"],
  },

  // --- Effects ---
  fx_vignette: {
    name: "Vignette",
    what: "Darkens the corners of the picture, like an old photo.",
    example: "Put any color or picture in and press Randomize to try strengths.",
    goesWith: ["pat_noise", "color_gradient", "fx_scanlines"],
  },
  fx_posterize: {
    name: "Posterize",
    what: "Squashes colors into just a few steps, like a poster or comic.",
    example: "Put a gradient in and set levels to 4: you get 4 bands of color.",
    goesWith: ["color_gradient", "color_palette", "fx_contrast"],
  },
  fx_invert: {
    name: "Invert",
    what: "Flips every color to its opposite: black becomes white, red becomes cyan.",
    example: "Wrap your whole picture in Invert for a photo-negative.",
    goesWith: ["color_picker", "color_gradient", "fx_hue_shift"],
  },
  fx_contrast: {
    name: "Contrast",
    what: "Makes the light parts lighter and the dark parts darker (above 1), or washes everything toward grey (below 1).",
    example: "Contrast 2 on a gradient makes hard, punchy colors.",
    goesWith: ["color_gradient", "fx_posterize", "pat_noise"],
  },
  fx_hue_shift: {
    name: "Hue shift",
    what: "Turns every color around the rainbow. Amount 1 goes all the way round.",
    example: "Plug time into the amount and all the colors cycle.",
    goesWith: ["in_time", "color_picker", "fx_invert"],
  },
  fx_scanlines: {
    name: "Scanlines",
    what: "Dark horizontal lines across the picture, like an old TV.",
    example: "Use about 100 lines and a strength of 0.4. Add pixelate for a full retro look.",
    goesWith: ["warp_pixelate", "fx_vignette", "color_gradient"],
  },

  fx_trail: {
    name: "Trail",
    what: "Remembers the last picture and fades it slowly, so anything bright leaves a glowing tail behind it. Fade 0.9 is a short tail, 0.98 is a long one.",
    example:
      "Drop it just under Final color with a moving glow inside, then move your mouse. Make the fade bigger for a longer tail.",
    goesWith: ["shape_glow", "in_mouse", "motion_orbit"],
  },
  fx_echo: {
    name: "Echo",
    what: "Like trail, but the old picture is also zoomed, turned and slid a little every frame. The echoes spiral away into a tunnel.",
    example: "Zoom 1.03 and turn 0.05 around a pulsing star. Try zoom below 1 to pull the echoes inward.",
    goesWith: ["shape_glow", "motion_pulse", "shape_star"],
  },
  fx_blur_trail: {
    name: "Blur trail",
    what: "Like trail, but the old picture is blurred a bit every frame, so the tail turns soft and smoky.",
    example: "Put a bright dot in and try blur 3 for a puff of smoke, or 0.5 for a crisp tail.",
    goesWith: ["fx_trail", "shape_glow", "motion_orbit"],
  },
  fx_prev_frame: {
    name: "Previous frame",
    what: "The color the picture had one frame ago, at a spot you choose (or right here). A building block for your own trail tricks.",
    example:
      "Mix it with a new color, or look at where it was shifted: previous frame at the screen position plus a little.",
    goesWith: ["math_mix", "in_uv", "fx_trail"],
  },

  // --- Math ---
  math_op: {
    name: "Calculate",
    what: "Add, subtract, multiply or divide two things. Works on numbers and on colors.",
    example: "Multiply a color by 0.5 to make it darker, or add two colors to mix light.",
    goesWith: ["val_number", "in_time", "color_palette"],
  },
  math_fn1: {
    name: "Function",
    what: "A one-input helper. sin wiggles up and down, fract keeps only the part after the dot, abs removes minus signs.",
    example: "sin of time goes smoothly from -1 to 1 and back, forever.",
    goesWith: ["in_time", "tf_repeat", "color_hsv"],
  },
  math_fn2: {
    name: "Function of two",
    what: "min and max pick the smaller or bigger one, pow raises to a power, mod is the left-over after dividing.",
    example: "mod of time and 1 counts from 0 to 1 and then starts again.",
    goesWith: ["in_time", "val_number", "math_op"],
  },
  math_clamp: {
    name: "Clamp",
    what: "Keeps a number between a smallest and a biggest value.",
    example: "Clamp between 0 and 1 so a color never gets too bright.",
    goesWith: ["math_op", "motion_wave", "color_palette"],
  },
  math_mix: {
    name: "Mix",
    what: "Blends smoothly from the first thing (amount 0) to the second (amount 1).",
    example: "Mix red and blue with amount from a pulse: the color breathes.",
    goesWith: ["color_picker", "motion_pulse", "val_vec3"],
  },
  math_smoothstep: {
    name: "Smooth step",
    what: "Turns a number into a smooth ramp: 0 before the first edge, 1 after the second, soft in between.",
    example: "Use it on the length from the middle to fade a vignette at the edges.",
    goesWith: ["math_length", "in_uv", "math_mix"],
  },
  math_length: {
    name: "Length",
    what: "How far a point is from (0, 0). Makes round things: same length means same ring.",
    example: "Length of the screen position, plugged into a palette: rainbow rings.",
    goesWith: ["in_uv", "color_palette", "math_smoothstep"],
  },
  math_distance: {
    name: "Distance",
    what: "How far apart two points are.",
    example: "Distance between the screen position and the mouse: bright near your cursor.",
    goesWith: ["in_uv", "in_mouse", "math_smoothstep"],
  },
  math_dot: {
    name: "Dot product",
    what: "Tells how much two directions point the same way. Used for shading and stripes.",
    example: "Dot of the screen position and a direction makes smooth diagonal stripes.",
    goesWith: ["in_uv", "val_vec2", "math_fn1"],
  },
  math_normalize: {
    name: "Normalize",
    what: "Keeps the direction of a vector but makes its length exactly 1.",
    example: "Normalize the mouse position to get only the direction you point in.",
    goesWith: ["in_mouse", "math_dot", "in_uv"],
  },

  math_step: {
    name: "Step",
    what: "A switch: gives 0 until the value reaches the edge, then 1.",
    example: "Step with edge 0.5 on a noise number turns it into black and white blobs.",
    goesWith: ["pat_noise", "in_time", "math_mix"],
  },
  math_select: {
    name: "If … then … else",
    what: "Picks one of two things. If a is bigger than b you get 'then', otherwise 'else'.",
    example: "If time is bigger than 3, show a red color, else show blue.",
    goesWith: ["in_time", "color_picker", "in_mouse_down"],
  },

  // --- Motion ---
  motion_wave: {
    name: "Wave",
    what: "A number that swings up and down smoothly as time passes.",
    example: "Plug a wave into a circle's radius and it breathes in and out.",
    goesWith: ["shape_circle", "tf_translate", "in_time"],
  },
  motion_pulse: {
    name: "Pulse",
    what: "Smoothly goes from 0 to 1 and back to 0, like a heartbeat.",
    example: "Use a slow pulse (speed 0.5) as the amount of a mix.",
    goesWith: ["math_mix", "shape_glow", "tf_scale"],
  },
  motion_random: {
    name: "Random",
    what: "A random-looking number between 0 and 1. The same input always gives the same answer.",
    example: "Use it on tile numbers to give every tile its own random color.",
    goesWith: ["tf_repeat", "color_hsv", "math_fn1"],
  },

  motion_ease: {
    name: "Ease",
    what: "Takes a number from 0 to 1 and makes it start slowly, go faster, then stop slowly.",
    example: "Ease of the fract of time makes a dot glide smoothly from one side to the other.",
    goesWith: ["in_time", "math_fn1", "tf_translate"],
  },
  motion_bounce: {
    name: "Bounce",
    what: "Goes up and down like a bouncing ball: 0, up to 1, back to 0, again and again.",
    example: "Plug it into the y of a move block and a circle bounces.",
    goesWith: ["tf_translate", "shape_circle", "val_vec2"],
  },
  motion_spin: {
    name: "Spin",
    what: "An angle that keeps growing, so things turn round and round. The number says how many full turns per second.",
    example: "Plug it into the angle of a rotate block.",
    goesWith: ["tf_rotate", "shape_star", "tf_kaleidoscope"],
  },
  motion_orbit: {
    name: "Orbit",
    what: "A point that travels round in a circle, like a moon around a planet.",
    example: "Plug it into a circle's position: a dot flying in a circle.",
    goesWith: ["shape_circle", "tf_translate", "shape_glow"],
  },
  motion_shake: {
    name: "Shake",
    what: "A little random jitter that jumps a few times a second, like an earthquake.",
    example: "Add it to the position (with Move) for a shaky picture.",
    goesWith: ["tf_translate", "val_get", "shape_circle"],
  },
  motion_tick: {
    name: "Tick",
    what: "Counts 0, 1, 2, 3 … in whole steps, like a clock. Pick how many ticks per second.",
    example: "Plug it into a random block so something changes every tick.",
    goesWith: ["motion_random", "color_hsv", "pat_random_tile"],
  },

  // --- Paint ---
  color_picker: {
    name: "Color",
    what: "A color you pick yourself. Click the swatch.",
    example: "Pick a color and plug it into a fill.",
    goesWith: ["shape_fill", "color_gradient", "math_mix"],
  },
  color_palette: {
    name: "Rainbow palette",
    what: "Turns one number into a smooth cycle of colors. Change t and the color glides around.",
    example: "Plug time into t and the whole screen flows through colors.",
    goesWith: ["in_time", "math_length", "out_final"],
  },
  color_gradient: {
    name: "Gradient",
    what: "A smooth blend from a bottom color to a top color.",
    example: "Dark blue at the bottom and purple at the top is a night sky.",
    goesWith: ["color_picker", "shape_glow", "math_op"],
  },
  color_hsv: {
    name: "Color from hue",
    what: "Make a color from hue (which color of the rainbow), saturation (how vivid) and brightness.",
    example: "Slide the hue from 0 to 1 to go all the way around the rainbow.",
    goesWith: ["in_time", "math_fn1", "motion_random"],
  },

  // --- Launch ---
  out_final: {
    name: "Final color",
    what: "The finish line. The color you plug in here is painted on every pixel. Use 'steps' to Remember things first.",
    example: "Plug a Fill, a Palette or any color in. Without a color the picture is black.",
    goesWith: ["shape_fill", "color_palette", "name_set"],
  },

  // --- Lab ---
  raw_glsl_expr: {
    name: "Raw color code",
    what: "Type a small piece of GLSL that makes a color. For when you want to try something blocks cannot do.",
    example: "Try: vec3(fragCoord.x / iResolution.x, 0.5, 0.5). Mistakes show up in the status line.",
    goesWith: ["out_final"],
  },
  raw_glsl_shader: {
    name: "Raw shader",
    what: "A whole Shadertoy shader. Paste code from shadertoy.com here and it runs.",
    example: "Paste a mainImage function. This replaces all other blocks, so be careful!",
    goesWith: [],
  },
};

/** Shader words, explained simply. @type {{ term: string, meaning: string }[]} */
export const glossary = [
  {
    term: "uv",
    meaning: "The address of a pixel on the screen. Here (0, 0) is the middle, and the short side goes from -1 to 1.",
  },
  {
    term: "SDF (distance field)",
    meaning:
      "A shape is stored as 'how far is this pixel from the shape?'. Negative means inside, 0 is the edge, positive is outside. That is why shapes are numbers until you fill them.",
  },
  {
    term: "palette",
    meaning: "A smooth loop of colors. Feed in a number and out comes a color; as the number grows the colors cycle.",
  },
  {
    term: "fract",
    meaning: "Keeps only the part after the dot: 2.75 becomes 0.75. Makes things repeat, like a sawtooth.",
  },
  {
    term: "mix",
    meaning: "Blend between two things. Amount 0 is all the first, 1 is all the second, 0.5 is half and half.",
  },
  {
    term: "smoothstep",
    meaning:
      "A soft switch. 0 before the first edge, 1 after the second, and a smooth slope in between. Makes soft edges.",
  },
  { term: "time", meaning: "Seconds since the shader started. Anything that uses time moves." },
  {
    term: "polar",
    meaning: "Describing a point by angle and distance from the middle instead of left/right and up/down.",
  },
  {
    term: "kaleidoscope",
    meaning: "Folding the picture into mirrored slices so one drawing repeats around the middle.",
  },
  {
    term: "hash / random",
    meaning:
      "A shader has no dice. A hash scrambles a number into one that looks random, but gives the same answer each time.",
  },
  {
    term: "vec2 / vec3 / vec4",
    meaning:
      "Bundles of 2, 3 or 4 numbers. A vec2 is a point, a vec3 is often a color (red, green, blue), a vec4 adds see-through-ness.",
  },
  {
    term: "iAudio",
    meaning:
      "The shader's ears: four numbers (loudness, bass, middle, treble) between 0 and 1. The microphone measures how strong each pitch is. Nothing is recorded: your sound never leaves this device and is never saved.",
  },
  {
    term: "trail / feedback",
    meaning:
      "The shader normally forgets everything between frames. A trail block lets it look at the previous picture, so it can fade it a little and draw on top. Repeat that sixty times a second and moving things leave glowing tails. Changing the blocks starts the trail fresh.",
  },
  {
    term: "demo beat",
    meaning:
      "A pretend song that plays while the microphone is off, so sound blocks still move. Press 🎤 on the picture to use real sound instead.",
  },
  {
    term: "challenge",
    meaning:
      "A little mission with a starting picture and a goal. The app checks your blocks as you build, and cheers when you get there.",
  },
  {
    term: "raw GLSL",
    meaning:
      "GLSL is the language graphics cards speak. The blocks write it for you; the Code button shows it, and Lab blocks let you type your own.",
  },
];

/** The 'Start here' steps. */
export const startSteps = [
  { title: "Pick a block", text: "Open a category on the left (try 🎨 Paint) and click a block to see it." },
  { title: "Snap it in", text: "Drag the block onto a socket of another block. Matching shapes click together." },
  { title: "Change a number", text: "Click any number to get a slider. The picture changes while you drag." },
  { title: "Press Randomize", text: "Hit 🎲 to shake up the numbers and colors. Undo brings the old picture back." },
];

/** Tips shown in the help drawer. */
export const tips = [
  "Click the canvas and press Space to pause, R to randomize, F for fullscreen.",
  "Stuck? Turn on Explain mode and click any block to learn what it does.",
  "Hold the mouse button on the picture to use the 'mouse pressed' block.",
  "The Code button shows the real GLSL your blocks write. You can copy it into shadertoy.com.",
  "Examples are great to take apart: change one number at a time and see what moves.",
  "📷 saves a picture of what you see. ⏺ records up to 10 seconds of video (3-2-1, then go!); press it again to stop. Both land in your Downloads folder.",
  "No ⏺ button? Your browser can't record videos of the picture (try a recent Chrome, Edge or Firefox). Photos and Export page still work. With Data Saver on, recording is switched off too.",
  "📄 Export page downloads one web page with your shader inside. Double-click it to play, even with no internet, or send it to a friend. Space pauses it.",
  "📁 Projects keeps named saves in this browser, with pictures. Download a project to move it to another computer, and Import to bring it back. Clearing your browser data erases saves, so download the ones you love.",
  "Autosave still remembers your last session; Projects are the saves you name yourself. 💾 Save writes over the project you are working on, and “Save as…” makes a new one.",
  "🎯 Challenges are little missions with hints. Pick one from the top bar or the Challenges tab here.",
  "Sound blocks (🔭 Sensors) show a 🎤 button on the picture. Nothing asks for your microphone until you press it, your sound never leaves this device, and nothing is ever recorded or saved. Without it you see a pretend “demo beat”.",
  "Trails: put a ✨ trail block just under Final color, with something bright that moves inside it (your mouse, an orbit). Hold the mouse button and paint with light. Changing the blocks wipes the old trail.",
  "Red outline on a block? The picture could not be drawn, and the glowing block is the one to check. “Details” under the picture shows the technical message.",
];

/** First-run checklist. `id`s are matched in ui/checklist.js. */
export const checklist = [
  { id: "number", label: "Change a number" },
  { id: "block", label: "Drag a new block in" },
  { id: "randomize", label: "Press Randomize 🎲" },
  { id: "mouse", label: "Try a mouse example" },
  { id: "colour", label: "Pick a color" },
];

/** Welcome-dialog one-liners, keyed by example id (see src/examples). */
export const exampleBlurbs = {
  "warp-tunnel": "Fly down a glowing tunnel at warp speed.",
  hyperspace: "Stars stretch into streaks as you jump.",
  plasma: "Gooey rainbow colors that never stop swirling.",
  rings: "Colorful rings spreading out from the middle.",
  kaleidoscope: "A spinning, mirrored flower.",
  "mouse-glow": "A light that follows your mouse.",
  starfield: "Drifting through a field of stars.",
  "lava-blobs": "Blobs that melt into each other.",
  "polka-dots": "Colorful dots drifting across the screen.",
  "rainbow-tunnel": "A rainbow spiral tunnel to fall into.",
  "falling-stars": "A shower of spinning stars.",
  "lava-lamp": "Slow glowing blobs of lava.",
  heartbeat: "A heart that goes thump-thump.",
  "mouse-sparkles": "Sparkles that dance around your mouse.",
  "ripple-pond": "Water ripples over a tiled pool floor.",
  "retro-tv": "Chunky pixels and scanlines, like an old TV.",
  "flag-designer": "A waving flag with stripes and stars to redesign.",
  "neon-city": "Race over a neon grid toward a city and a setting sun.",
  "comet-trail": "A glowing comet that follows your mouse and leaves a tail.",
  "light-painting": "Hold the mouse button and paint with slowly fading light.",
  "orbit-trails": "Little suns circling with long, bendy tails.",
  "echo-tunnel": "A pulsing star echoing into an endless spiral tunnel.",
  "rainbow-snake": "A snake whose tail changes color as it slithers.",
  "sparkle-fade": "Random sparks that pop and fade away.",
  "sound-pulse": "A ring that thumps with the beat. Turn on the microphone, or watch the demo beat.",
};

/** Ids of the examples offered in the Welcome dialog. */
export const welcomeExamples = ["warp-tunnel", "plasma", "mouse-glow", "kaleidoscope", "lava-blobs", "rings"];
