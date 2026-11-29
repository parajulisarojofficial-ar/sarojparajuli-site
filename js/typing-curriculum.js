/**
 * ============================================================================
 * SUPER TYPIST — Keyboard Practice Journal Curriculum Data
 * Complete 5-Week x 6-Day (30 Lessons) Touch-Typing Program
 * Includes finger map, posture setup, 5 golden rules, routine, grown-up guide
 * ============================================================================
 */

(function (global) {
  "use strict";

  const FINGER_GROUPS = {
    pinky: { id: "pinky", label: "Pinky", colorVar: "var(--tt-pinky)" },
    ring: { id: "ring", label: "Ring", colorVar: "var(--tt-ring)" },
    middle: { id: "middle", label: "Middle", colorVar: "var(--tt-middle)" },
    index: { id: "index", label: "Index", colorVar: "var(--tt-index)" },
    thumb: { id: "thumb", label: "Thumb", colorVar: "var(--tt-thumb)" }
  };

  // Visual QWERTY keyboard layout with exact finger & hand assignments
  const KEYBOARD_ROWS = [
    [
      { code: "Digit1", label: "1", shift: "!", finger: "pinky", hand: "left", fingerLabel: "Left Pinky" },
      { code: "Digit2", label: "2", shift: "@", finger: "ring", hand: "left", fingerLabel: "Left Ring" },
      { code: "Digit3", label: "3", shift: "#", finger: "middle", hand: "left", fingerLabel: "Left Middle" },
      { code: "Digit4", label: "4", shift: "$", finger: "index", hand: "left", fingerLabel: "Left Index" },
      { code: "Digit5", label: "5", shift: "%", finger: "index", hand: "left", fingerLabel: "Left Index" },
      { code: "Digit6", label: "6", shift: "^", finger: "index", hand: "right", fingerLabel: "Right Index" },
      { code: "Digit7", label: "7", shift: "&", finger: "index", hand: "right", fingerLabel: "Right Index" },
      { code: "Digit8", label: "8", shift: "*", finger: "middle", hand: "right", fingerLabel: "Right Middle" },
      { code: "Digit9", label: "9", shift: "(", finger: "ring", hand: "right", fingerLabel: "Right Ring" },
      { code: "Digit0", label: "0", shift: ")", finger: "pinky", hand: "right", fingerLabel: "Right Pinky" },
      { code: "Backspace", label: "⌫", display: "Back", finger: "pinky", hand: "right", fingerLabel: "Right Pinky", wide: "w-back", special: true }
    ],
    [
      { code: "KeyQ", label: "q", shift: "Q", finger: "pinky", hand: "left", fingerLabel: "Left Pinky" },
      { code: "KeyW", label: "w", shift: "W", finger: "ring", hand: "left", fingerLabel: "Left Ring" },
      { code: "KeyE", label: "e", shift: "E", finger: "middle", hand: "left", fingerLabel: "Left Middle" },
      { code: "KeyR", label: "r", shift: "R", finger: "index", hand: "left", fingerLabel: "Left Index" },
      { code: "KeyT", label: "t", shift: "T", finger: "index", hand: "left", fingerLabel: "Left Index" },
      { code: "KeyY", label: "y", shift: "Y", finger: "index", hand: "right", fingerLabel: "Right Index" },
      { code: "KeyU", label: "u", shift: "U", finger: "index", hand: "right", fingerLabel: "Right Index" },
      { code: "KeyI", label: "i", shift: "I", finger: "middle", hand: "right", fingerLabel: "Right Middle" },
      { code: "KeyO", label: "o", shift: "O", finger: "ring", hand: "right", fingerLabel: "Right Ring" },
      { code: "KeyP", label: "p", shift: "P", finger: "pinky", hand: "right", fingerLabel: "Right Pinky" }
    ],
    [
      { code: "KeyA", label: "a", shift: "A", finger: "pinky", hand: "left", fingerLabel: "Left Pinky", home: true },
      { code: "KeyS", label: "s", shift: "S", finger: "ring", hand: "left", fingerLabel: "Left Ring", home: true },
      { code: "KeyD", label: "d", shift: "D", finger: "middle", hand: "left", fingerLabel: "Left Middle", home: true },
      { code: "KeyF", label: "f", shift: "F", finger: "index", hand: "left", fingerLabel: "Left Index", home: true, bump: true },
      { code: "KeyG", label: "g", shift: "G", finger: "index", hand: "left", fingerLabel: "Left Index" },
      { code: "KeyH", label: "h", shift: "H", finger: "index", hand: "right", fingerLabel: "Right Index" },
      { code: "KeyJ", label: "j", shift: "J", finger: "index", hand: "right", fingerLabel: "Right Index", home: true, bump: true },
      { code: "KeyK", label: "k", shift: "K", finger: "middle", hand: "right", fingerLabel: "Right Middle", home: true },
      { code: "KeyL", label: "l", shift: "L", finger: "ring", hand: "right", fingerLabel: "Right Ring", home: true },
      { code: "Semicolon", label: ";", shift: ":", finger: "pinky", hand: "right", fingerLabel: "Right Pinky", home: true },
      { code: "Quote", label: "'", shift: "\"", finger: "pinky", hand: "right", fingerLabel: "Right Pinky" }
    ],
    [
      { code: "ShiftLeft", label: "Shift", display: "L Shift", finger: "pinky", hand: "left", fingerLabel: "Left Pinky", wide: "w-shift", special: true },
      { code: "KeyZ", label: "z", shift: "Z", finger: "pinky", hand: "left", fingerLabel: "Left Pinky" },
      { code: "KeyX", label: "x", shift: "X", finger: "ring", hand: "left", fingerLabel: "Left Ring" },
      { code: "KeyC", label: "c", shift: "C", finger: "middle", hand: "left", fingerLabel: "Left Middle" },
      { code: "KeyV", label: "v", shift: "V", finger: "index", hand: "left", fingerLabel: "Left Index" },
      { code: "KeyB", label: "b", shift: "B", finger: "index", hand: "left", fingerLabel: "Left Index" },
      { code: "KeyN", label: "n", shift: "N", finger: "index", hand: "right", fingerLabel: "Right Index" },
      { code: "KeyM", label: "m", shift: "M", finger: "index", hand: "right", fingerLabel: "Right Index" },
      { code: "Comma", label: ",", shift: "<", finger: "middle", hand: "right", fingerLabel: "Right Middle" },
      { code: "Period", label: ".", shift: ">", finger: "ring", hand: "right", fingerLabel: "Right Ring" },
      { code: "Slash", label: "/", shift: "?", finger: "pinky", hand: "right", fingerLabel: "Right Pinky" },
      { code: "ShiftRight", label: "Shift", display: "R Shift", finger: "pinky", hand: "right", fingerLabel: "Right Pinky", wide: "w-shift", special: true }
    ],
    [
      { code: "Space", label: " ", display: "Space Bar (Thumbs)", finger: "thumb", hand: "both", fingerLabel: "Either Thumb", wide: "w-space" }
    ]
  ];

  // Build reverse lookup: character -> { code, finger, hand, fingerLabel, needsShift, shiftCode }
  const CHAR_KEY_MAP = {};
  KEYBOARD_ROWS.forEach((row) => {
    row.forEach((k) => {
      if (k.special) return;
      CHAR_KEY_MAP[k.label] = {
        code: k.code,
        baseLabel: k.label,
        finger: k.finger,
        hand: k.hand,
        fingerLabel: k.fingerLabel,
        needsShift: false,
        shiftCode: null
      };
      if (k.shift) {
        // Opposite-hand Shift rule from Week 4
        const shiftCode = k.hand === "left" ? "ShiftRight" : "ShiftLeft";
        const shiftLabel = k.hand === "left" ? "Right Shift (Pinky)" : "Left Shift (Pinky)";
        CHAR_KEY_MAP[k.shift] = {
          code: k.code,
          baseLabel: k.label,
          finger: k.finger,
          hand: k.hand,
          fingerLabel: k.fingerLabel,
          needsShift: true,
          shiftCode,
          shiftLabel
        };
      }
    });
  });

  const WEEKS = [
    {
      week: 1,
      title: "Home Row",
      subtitle: "A S D F G H J K L ;",
      goalWpm: 5,
      difficulty: "Beginner",
      summary: "Build muscle memory on the center home row and feel the bumps on F and J."
    },
    {
      week: 2,
      title: "Top Row",
      subtitle: "Q W E R T Y U I O P",
      goalWpm: 8,
      difficulty: "Elementary",
      summary: "Reach up from the home row with individual fingers and snap right back home."
    },
    {
      week: 3,
      title: "Bottom Row",
      subtitle: "Z X C V B N M , . /",
      goalWpm: 10,
      difficulty: "Intermediate",
      summary: "Complete all 26 letters of the alphabet plus commas, periods, and slashes."
    },
    {
      week: 4,
      title: "Shift & Punctuation",
      subtitle: "Aa Bb Cc ? ' . ,",
      goalWpm: 12,
      difficulty: "Upper Intermediate",
      summary: "Master opposite-hand Shift capitals, apostrophes, question marks, and short stories."
    },
    {
      week: 5,
      title: "Number Row",
      subtitle: "1 2 3 4 5 6 7 8 9 0 !",
      goalWpm: 15,
      difficulty: "Super Typist",
      summary: "Reach the full number row and exclamation marks to complete the entire keyboard."
    }
  ];

  // Exact 30 daily lessons from Super_Typist_Keyboard_Practice_Journal.docx
  const LESSONS = [
    // ======================= WEEK 1 · HOME ROW =======================
    {
      dayKey: "W1-D1",
      week: 1,
      day: 1,
      title: "Meet F and J",
      focusKeys: "F, J",
      newKeyCodes: ["KeyF", "KeyJ", "Space"],
      tip: "Feel the little bumps on F and J. They are your landmarks, so your fingers can find home without looking!",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "f j f j f j f j f j f j f j f j",
            "ff jj ff jj ff jj ff jj ff jj"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Practice",
          lines: [
            "fff jjj fff jjj fff jjj fff jjj",
            "fj fj fj jf jf jf fj fj fj jf jf jf",
            "ffj jjf ffj jjf ffj jjf ffj jjf"
          ]
        },
        {
          id: 3,
          label: "Station 3 · Challenge",
          lines: [
            "fjf jfj fjf jfj fff jjj fj jf ff jj",
            "jf jf ff ff jj jj fj fj jjj fff jjf"
          ]
        }
      ]
    },
    {
      dayKey: "W1-D2",
      week: 1,
      day: 2,
      title: "Middle Finger Mission (D and K)",
      focusKeys: "D, K",
      newKeyCodes: ["KeyD", "KeyK"],
      tip: "Curve your fingers like you are holding a small ball. Tap lightly. Don't press hard!",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "fj fj dk dk fj fj dk dk fj dk",
            "dd kk dd kk ddd kkk dd kk ddd kkk"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Practice",
          lines: [
            "dk kd dk kd fd kj fd kj dj kf dj kf",
            "dfd kjk dfd kjk fdf jkj fdf jkj",
            "dkf jkd dkf jkd fdk kjd fdk kjd"
          ]
        },
        {
          id: 3,
          label: "Station 3 · Challenge",
          lines: [
            "fj dk jf kd fd kj df jk dd kk ff jj",
            "jdk kfj kdj jfd dkj jkf kfd dfj"
          ]
        }
      ]
    },
    {
      dayKey: "W1-D3",
      week: 1,
      day: 3,
      title: "Ring Finger Rally (S and L)",
      focusKeys: "S, L",
      newKeyCodes: ["KeyS", "KeyL"],
      tip: "Ring fingers feel lazy at first. That is normal! They get stronger every single day.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "fj dk sl fj dk sl fj dk sl fj dk",
            "ss ll ss ll sss lll ss ll sss lll"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Practice",
          lines: [
            "sl ls sl ls sd lk sd lk sf lj sf lj",
            "sdf lkj sdf lkj sjk ldf sjk ldf",
            "sls lsl sls lsl dsd klk dsd klk"
          ]
        },
        {
          id: 3,
          label: "Station 3 · Challenge",
          lines: [
            "fjds kjls fjds kjls dskl jfls dskl",
            "lds fjk sld kjf lsk fjd slj kdf"
          ]
        }
      ]
    },
    {
      dayKey: "W1-D4",
      week: 1,
      day: 4,
      title: "Pinky Power! Your First Real Words",
      focusKeys: "A, ;",
      newKeyCodes: ["KeyA", "Semicolon"],
      tip: "Pinkies are the weakest fingers, so go slowly. Accuracy beats speed. For now, ; is our pretend full stop.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "aa ;; aa ;; aaa ;;; aa ;; aaa ;;;",
            "asdf jkl; asdf jkl; asdf jkl;"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Real Words",
          lines: [
            "ads add all ask sad dad fad lad",
            "fall flak flask salad lass dads",
            "alas asks adds falls fads lads sass"
          ]
        },
        {
          id: 3,
          label: "Station 3 · Sentences",
          lines: [
            "all lads ask dad; dad asks all lads;",
            "a lad falls; a sad dad adds a salad;"
          ]
        }
      ]
    },
    {
      dayKey: "W1-D5",
      week: 1,
      day: 5,
      title: "Index Stretch (G and H)",
      focusKeys: "G, H",
      newKeyCodes: ["KeyG", "KeyH"],
      tip: "Index fingers do double duty: F reaches to G, J reaches to H, then both go straight back home.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "gg hh gg hh ggg hhh gh hg gh hg",
            "fg fg jh jh fg fg jh jh fgf jhj"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Real Words",
          lines: [
            "had has half hall dash lash flash",
            "gas gal glad glass flag flags saga",
            "shall slash ash ask ads add all had"
          ]
        },
        {
          id: 3,
          label: "Station 3 · Sentences",
          lines: [
            "dad has a glass; a lad has a flask;",
            "a glad lad has half a salad;"
          ]
        }
      ]
    },
    {
      dayKey: "W1-D6",
      week: 1,
      day: 6,
      title: "Home Row Champion Day",
      focusKeys: "Whole Home Row",
      newKeyCodes: ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon"],
      isChampionDay: true,
      tip: "Today is the weekly challenge. Stay calm, breathe, and type with a smile. Accuracy first!",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "asdfg hjkl; asdfg hjkl; asdfg hjkl;",
            "fdsa ;lkj fdsa ;lkj fdsa ;lkj"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Word Parade",
          lines: [
            "had has half hall dash lash flash glad",
            "salad glass flask flag saga shall slash"
          ]
        },
        {
          id: 3,
          label: "Station 3 · 1-Minute Test",
          isTimedTest: true,
          durationSec: 60,
          lines: [
            "dad has a glass; a lad has a flask;",
            "all lads shall dash; dad adds a salad;",
            "all lads ask; all dads had a flask;",
            "alas; a glad dad has half a salad;"
          ]
        }
      ]
    },

    // ======================= WEEK 2 · TOP ROW =======================
    {
      dayKey: "W2-D1",
      week: 2,
      day: 1,
      title: "Up to E and I",
      focusKeys: "E, I",
      newKeyCodes: ["KeyE", "KeyI"],
      tip: "E is the most-used letter in English! Reach up with your middle finger, tap, and come straight back home.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "dd ee dd ee kk ii kk ii de ed ki ik",
            "ded kik ded kik did kid did kid"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Real Words",
          lines: [
            "he she see sea seal seed feed deed",
            "like lake life file side slide glide",
            "kid kids kiss skis said sail desk disk"
          ]
        },
        {
          id: 3,
          label: "Station 3 · Sentences",
          lines: [
            "she likes a salad; he likes a fish;",
            "he said a lad fell; she sees a lake;"
          ]
        }
      ]
    },
    {
      dayKey: "W2-D2",
      week: 2,
      day: 2,
      title: "R and U Reach",
      focusKeys: "R, U",
      newKeyCodes: ["KeyR", "KeyU"],
      tip: "Reach with the finger, not with your whole hand. Your wrists stay still and calm.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "fr fr ju ju fr ju rf uj rf uj fr ju",
            "rfr uju rfr uju fur rug fur rug"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Real Words",
          lines: [
            "red rug rule rush sure use user",
            "hair hard dark lark area free rise",
            "girl girls fuel fire surf sugar jug"
          ]
        },
        {
          id: 3,
          label: "Station 3 · Sentences",
          lines: [
            "she has a red rug; he has a jug;",
            "a girl hugs a lad; a lad hugs a girl;"
          ]
        }
      ]
    },
    {
      dayKey: "W2-D3",
      week: 2,
      day: 3,
      title: "T and Y Stretch",
      focusKeys: "T, Y",
      newKeyCodes: ["KeyT", "KeyY"],
      tip: "T and Y are the longest reach for your index fingers. Stretch, tap, and snap back home.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "ft ft jy jy ft jy rt uy ft jy tf yj",
            "tft yjy tft yjy tie yes tie yes"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Real Words",
          lines: [
            "the that this they yes yet tea key",
            "tree three eight shirt skirt tired",
            "ready steady study sturdy tasty daily"
          ]
        },
        {
          id: 3,
          label: "Station 3 · Sentences",
          lines: [
            "the lady likes the tasty turkey;",
            "the girl said that she is ready;"
          ]
        }
      ]
    },
    {
      dayKey: "W2-D4",
      week: 2,
      day: 4,
      title: "W and O Ring Reach",
      focusKeys: "W, O",
      newKeyCodes: ["KeyW", "KeyO"],
      tip: "Ring fingers again! W and O sit right above S and L, so just reach up and back.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "sw sw lo lo sw lo ws ol sw lo wo ow",
            "wow low wow low owl owl row row"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Real Words",
          lines: [
            "we was who how you your out our hour",
            "word words work world would should",
            "good look took soft joke floor door"
          ]
        },
        {
          id: 3,
          label: "Station 3 · Sentences",
          lines: [
            "we look at the yellow flower;",
            "the owl said hello to the tower;"
          ]
        }
      ]
    },
    {
      dayKey: "W2-D5",
      week: 2,
      day: 5,
      title: "Pinky Peak (Q and P)",
      focusKeys: "Q, P",
      newKeyCodes: ["KeyQ", "KeyP"],
      tip: "Q and P are the biggest pinky stretch. Go slowly, because they get easier fast!",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "aq ;p aq ;p qa p; qa p; aq ;p",
            "qaq p;p qaq p;p pup pup pie pie"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Real Words",
          lines: [
            "pie pig pet pot pop pup pool poor pour",
            "quiet quilt quote quail quirk equal",
            "square super supper help keep sleep"
          ]
        },
        {
          id: 3,
          label: "Station 3 · Sentences",
          lines: [
            "the pretty puppy likes to play;",
            "please keep quiet; the people sleep;"
          ]
        }
      ]
    },
    {
      dayKey: "W2-D6",
      week: 2,
      day: 6,
      title: "Top Row Champion Day",
      focusKeys: "Whole Top Row",
      newKeyCodes: ["KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP"],
      isChampionDay: true,
      tip: "Top row complete! Keep a steady rhythm: tap, tap, tap, not rush, rush, rush.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "qwert yuiop qwert yuiop qwert yuiop",
            "asdfg hjkl; qwert yuiop; asdfg hjkl;"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Word Parade",
          lines: [
            "the quiet people follow the yellow kite",
            "write your story; she should play it"
          ]
        },
        {
          id: 3,
          label: "Station 3 · 1-Minute Test",
          isTimedTest: true,
          durationSec: 60,
          lines: [
            "she should write her story today;",
            "the yellow kite flies up so high;",
            "the quiet people follow the lady;",
            "she sleeps; he plays; they all quit;"
          ]
        }
      ]
    },

    // ======================= WEEK 3 · BOTTOM ROW =======================
    {
      dayKey: "W3-D1",
      week: 3,
      day: 1,
      title: "Down to V and N",
      focusKeys: "V, N",
      newKeyCodes: ["KeyV", "KeyN"],
      tip: "Reach down with a hooked finger, tap, and spring back home like a little frog.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "fv fv jn jn fv jn vf nj fv jn vf nj",
            "vfv njn vfv njn van van fun fun"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Real Words",
          lines: [
            "and on in no not now new net one",
            "never seven even over very have give",
            "live love drive river silver gloves"
          ]
        },
        {
          id: 3,
          label: "Station 3 · Sentences",
          lines: [
            "the river is very long and green;",
            "never give up; live and learn;"
          ]
        }
      ]
    },
    {
      dayKey: "W3-D2",
      week: 3,
      day: 2,
      title: "B and M Stretch",
      focusKeys: "B, M",
      newKeyCodes: ["KeyB", "KeyM"],
      tip: "B and M: your index fingers slide sideways. F goes to B, and J goes to M.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "fb fb jm jm fb jm bf mj fb jm bf mj",
            "bfb mjm bfb mjm bun bun mum mum"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Real Words",
          lines: [
            "be by but big bed bad bag bird blue",
            "bring brown bread brave book boy best",
            "me my may many make name same game"
          ]
        },
        {
          id: 3,
          label: "Station 3 · Sentences",
          lines: [
            "my mother made bread this morning;",
            "the big brown monkey ate my bread;"
          ]
        }
      ]
    },
    {
      dayKey: "W3-D3",
      week: 3,
      day: 3,
      title: "C and the Comma",
      focusKeys: "C, ,",
      newKeyCodes: ["KeyC", "Comma"],
      tip: "A comma is a tiny pause. Use your right middle finger for it, then press Space once.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "dc dc k, k, dc k, cd ,k cd ,k",
            "cdc k,k cdc k,k cut, cut, cut,"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Real Words",
          lines: [
            "can cat cut cup cap car cake call came",
            "clean clear class clock cloud cool",
            "school teacher chair pencil picture"
          ]
        },
        {
          id: 3,
          label: "Station 3 · Sentences",
          lines: [
            "the cat, the cow, and the chicken came;",
            "i can carry a cup, a clock, and a cap;"
          ]
        }
      ]
    },
    {
      dayKey: "W3-D4",
      week: 3,
      day: 4,
      title: "X and the Period",
      focusKeys: "X, .",
      newKeyCodes: ["KeyX", "Period"],
      tip: "The period ends a sentence. Press it with your right ring finger, then tap Space once.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "sx sx l. l. sx l. xs .l sx l. xs .l",
            "xsx l.l xsx l.l box. fox. six. mix."
          ]
        },
        {
          id: 2,
          label: "Station 2 · Real Words",
          lines: [
            "box fox six mix fix wax tax next text",
            "exit exam extra excuse example expert",
            "explain except express relax taxi"
          ]
        },
        {
          id: 3,
          label: "Station 3 · Sentences",
          lines: [
            "six foxes sat next to the exit.",
            "please relax, and explain the example."
          ]
        }
      ]
    },
    {
      dayKey: "W3-D5",
      week: 3,
      day: 5,
      title: "Z and the Slash: Every Letter!",
      focusKeys: "Z, /",
      newKeyCodes: ["KeyZ", "Slash"],
      tip: "Z is rare, so practise it a little and move on. Today you finish all 26 letters of the alphabet!",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "az az ;/ ;/ az ;/ za /; za /;",
            "zaz /;/ zaz /;/ zip zoo zero zebra"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Real Words",
          lines: [
            "zip zoo zero zebra zone zoom size",
            "lazy crazy puzzle pizza fizz buzz jazz",
            "and/or yes/no he/she his/her"
          ]
        },
        {
          id: 3,
          label: "Station 3 · Pangram Challenge",
          lines: [
            "the quick brown fox jumps",
            "over the lazy dog."
          ]
        }
      ]
    },
    {
      dayKey: "W3-D6",
      week: 3,
      day: 6,
      title: "Bottom Row Champion Day",
      focusKeys: "Whole Bottom Row",
      newKeyCodes: ["KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma", "Period", "Slash"],
      isChampionDay: true,
      tip: "You now know every letter! Today's job: stay accurate and stay relaxed.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "zxcvb nm,./ zxcvb nm,./ zxcvb nm,./",
            "fv jn fb jm dc k, sx l. az ;/"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Word Parade",
          lines: [
            "cave cube move zoom next fix jump blow",
            "bring zebra mix vowel crazy buzz lunch"
          ]
        },
        {
          id: 3,
          label: "Station 3 · 1-Minute Test",
          isTimedTest: true,
          durationSec: 60,
          lines: [
            "the brave zebra jumps over a box.",
            "my cat can climb, jump, and run.",
            "six quick foxes zoom past the van.",
            "we love to play, learn, and grow."
          ]
        }
      ]
    },

    // ======================= WEEK 4 · CAPITALS & PUNCTUATION =======================
    {
      dayKey: "W4-D1",
      week: 4,
      day: 1,
      title: "Shift Left: Capital Letters",
      focusKeys: "Left Shift",
      newKeyCodes: ["ShiftLeft"],
      tip: "Use the Shift key on the OPPOSITE hand from the letter. Hold Shift, tap the letter, let go.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "Jj Kk Ll Jj Kk Ll Jj Kk Ll Jj Kk Ll",
            "Hh Nn Mm Oo Pp Uu Ii Yy Hh Nn Mm"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Names and Words",
          lines: [
            "Jack Kim Lily Noah Mia Hana Omar Uma",
            "Isha Priya Yuki Liam Nina Molly Holly",
            "Hello. Yes. No. Okay. Please. Maybe."
          ]
        },
        {
          id: 3,
          label: "Station 3 · Sentences",
          lines: [
            "Jack and Kim like milk.",
            "Lily hugs Mia, and Noah helps Hana."
          ]
        }
      ]
    },
    {
      dayKey: "W4-D2",
      week: 4,
      day: 2,
      title: "Shift Right: More Capitals",
      focusKeys: "Right Shift",
      newKeyCodes: ["ShiftRight"],
      tip: "Same trick: letter on the left hand means Shift on the right. Hold, tap, release.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "Aa Ss Dd Ff Gg Aa Ss Dd Ff Gg Aa Ss",
            "Qq Ww Ee Rr Tt Zz Xx Cc Vv Bb"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Names and Days",
          lines: [
            "Sam Dan Ben Zoe Eve Tara Fred Ella",
            "Amy Cara Vera Wendy Quinn Greg Tess",
            "Tuesday Wednesday Thursday Friday"
          ]
        },
        {
          id: 3,
          label: "Station 3 · Sentences",
          lines: [
            "Sam and Ben are at the zoo.",
            "Tara and Fred read a story."
          ]
        }
      ]
    },
    {
      dayKey: "W4-D3",
      week: 4,
      day: 3,
      title: "Capitals, Commas and Periods",
      focusKeys: "Capital + , + .",
      newKeyCodes: ["ShiftLeft", "ShiftRight", "Comma", "Period"],
      tip: "Capital letter first. Period last. Press Space once after a period or comma.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "Aa Jj Ss Kk Dd Ll Ff Hh Gg Yy Tt Uu",
            "Alert, Brave, Clever, Daring, Eager."
          ]
        },
        {
          id: 2,
          label: "Station 2 · Sentences",
          lines: [
            "The sun is hot. The sky is blue.",
            "My name is Sam. I like to play.",
            "We went to the park, and we played.",
            "It is Monday. We have school today."
          ]
        },
        {
          id: 3,
          label: "Station 3 · Challenge",
          lines: [
            "Please, thank you, and sorry.",
            "Kind words are free. Use them often."
          ]
        }
      ]
    },
    {
      dayKey: "W4-D4",
      week: 4,
      day: 4,
      title: "Apostrophe and Question Mark",
      focusKeys: "' , ?",
      newKeyCodes: ["Quote", "Slash"],
      tip: "The apostrophe key sits just right of the semicolon. For a question mark, hold Shift and press the / key.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "it's it's don't don't I'm I'm can't",
            "Who? What? When? Where? Why? How?"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Practice",
          lines: [
            "What's your name? How old are you?",
            "Don't worry. It's okay. I'm here.",
            "Can I have some water? Yes, you can.",
            "Isn't it a lovely day? Let's play."
          ]
        },
        {
          id: 3,
          label: "Station 3 · Challenge",
          lines: [
            "Where's my bag? I can't find it.",
            "That's Sam's dog. It's very friendly."
          ]
        }
      ]
    },
    {
      dayKey: "W4-D5",
      week: 4,
      day: 5,
      title: "Story Time",
      focusKeys: "Everything Together",
      newKeyCodes: ["ShiftLeft", "ShiftRight", "Quote"],
      tip: "Keep a gentle rhythm. A long story is just a lot of short words in a row.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "Aa Bb Cc Dd Ee Ff Gg Hh Ii Jj Kk Ll Mm",
            "Nn Oo Pp Qq Rr Ss Tt Uu Vv Ww Xx Yy Zz"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Max the Dog",
          lines: [
            "Max is a little dog. He lives with Zoe.",
            "Every day, they walk to the park.",
            "Max likes to chase the ball. Zoe laughs.",
            "Then they go home and have a snack."
          ]
        },
        {
          id: 3,
          label: "Station 3 · Tongue Twisters",
          lines: [
            "She sells sea shells by the sea shore.",
            "Betty Botter bought some butter."
          ]
        }
      ]
    },
    {
      dayKey: "W4-D6",
      week: 4,
      day: 6,
      title: "Capitals Champion Day",
      focusKeys: "Shift, Capitals & Punctuation",
      newKeyCodes: ["ShiftLeft", "ShiftRight", "Quote", "Comma", "Period", "Slash"],
      isChampionDay: true,
      tip: "Before you finish a sentence, check: Capital? Punctuation? Spaces? Then you are a pro!",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "Sam, Ben, Zoe, Kim, Liam, and Priya.",
            "Is it Monday? Yes, it's Monday."
          ]
        },
        {
          id: 2,
          label: "Station 2 · Practice",
          lines: [
            "The brave zebra can't jump over a box.",
            "Quick foxes jump. Lazy dogs sleep."
          ]
        },
        {
          id: 3,
          label: "Station 3 · 1-Minute Test",
          isTimedTest: true,
          durationSec: 60,
          lines: [
            "Good typists look at the screen.",
            "They keep fingers on the home row.",
            "Slow and steady wins the race.",
            "Want to type faster? Keep practicing."
          ]
        }
      ]
    },

    // ======================= WEEK 5 · NUMBER ROW =======================
    {
      dayKey: "W5-D1",
      week: 5,
      day: 1,
      title: "Numbers 4 and 7",
      focusKeys: "4, 7",
      newKeyCodes: ["Digit4", "Digit7"],
      tip: "The number row is far away. Reach with the finger, tap, and come straight home. F reaches to 4, and J reaches to 7.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "44 77 44 77 444 777 47 74 47 74",
            "f4f j7j f4f j7j 474 747 474 747"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Numbers and Words",
          lines: [
            "4 cats, 7 dogs, 47 birds, 74 fish.",
            "I have 4 pencils and 7 erasers.",
            "Room 47 is next to room 74.",
            "Is 7 bigger than 4? Yes, it is."
          ]
        },
        {
          id: 3,
          label: "Station 3 · Challenge",
          lines: [
            "My lucky numbers are 4 and 7.",
            "There are 7 days in a week."
          ]
        }
      ]
    },
    {
      dayKey: "W5-D2",
      week: 5,
      day: 2,
      title: "Numbers 5 and 6",
      focusKeys: "5, 6",
      newKeyCodes: ["Digit5", "Digit6"],
      tip: "5 and 6 are index-finger stretches, just like T and Y. Left index for 5, right index for 6.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "55 66 55 66 555 666 56 65 56 65",
            "f5f j6j f5f j6j 565 656 565 656"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Numbers and Words",
          lines: [
            "5 apples, 6 oranges, 56 grapes.",
            "My sister is 5. My brother is 6.",
            "A hand has 5 fingers.",
            "A cube has 6 faces."
          ]
        },
        {
          id: 3,
          label: "Station 3 · Challenge",
          lines: [
            "Count 4, 5, 6, 7, 6, 5, 4.",
            "Page 45, page 56, page 67."
          ]
        }
      ]
    },
    {
      dayKey: "W5-D3",
      week: 5,
      day: 3,
      title: "Numbers 3 and 8",
      focusKeys: "3, 8",
      newKeyCodes: ["Digit3", "Digit8"],
      tip: "Middle fingers again! D reaches up to 3, and K reaches up to 8.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "33 88 33 88 333 888 38 83 38 83",
            "d3d k8k d3d k8k 383 838 383 838"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Numbers and Words",
          lines: [
            "3 pens, 8 pencils, 38 books.",
            "My team has 8 players and 3 coaches.",
            "A spider has 8 legs.",
            "A triangle has 3 sides."
          ]
        },
        {
          id: 3,
          label: "Station 3 · Challenge",
          lines: [
            "Count 3, 4, 5, 6, 7, 8.",
            "I eat 3 meals a day."
          ]
        }
      ]
    },
    {
      dayKey: "W5-D4",
      week: 5,
      day: 4,
      title: "Numbers 2 and 9",
      focusKeys: "2, 9",
      newKeyCodes: ["Digit2", "Digit9"],
      tip: "Ring fingers: S reaches up to 2, and L reaches up to 9. Easy and steady.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "22 99 22 99 222 999 29 92 29 92",
            "s2s l9l s2s l9l 292 929 292 929"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Numbers and Words",
          lines: [
            "A cat has 9 lives.",
            "We have 2 eyes and 2 ears.",
            "Room 29 is on floor 2.",
            "Type 2, 29, 92, 292, and 929."
          ]
        },
        {
          id: 3,
          label: "Station 3 · Challenge",
          lines: [
            "Count back 9, 8, 7, 6, 5, 4, 3, 2.",
            "Nine is 9. Two is 2."
          ]
        }
      ]
    },
    {
      dayKey: "W5-D5",
      week: 5,
      day: 5,
      title: "Numbers 1 and 0 (and the ! mark)",
      focusKeys: "1, 0, !",
      newKeyCodes: ["Digit1", "Digit0"],
      tip: "Pinkies for 1 and 0. To make an exclamation mark, hold Shift and press 1.",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "11 00 11 00 111 000 10 01 10 01",
            "a1a ;0; a1a ;0; 101 010 101 010"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Numbers and Words",
          lines: [
            "I have 10 fingers and 10 toes!",
            "Ready, set, go! 1, 2, 3!",
            "Wow! I typed 10 lines today!",
            "Type 10, 100, 1001, and 1010!"
          ]
        },
        {
          id: 3,
          label: "Station 3 · Finale",
          lines: [
            "0 1 2 3 4 5 6 7 8 9 9 8 7 6 5 4 3 2 1 0",
            "Hooray! I know the whole keyboard!"
          ]
        }
      ]
    },
    {
      dayKey: "W5-D6",
      week: 5,
      day: 6,
      title: "Number Champion Day",
      focusKeys: "Whole Number Row (1–0)",
      newKeyCodes: ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0"],
      isChampionDay: true,
      tip: "Numbers need practice just like letters. Slow and accurate wins!",
      stations: [
        {
          id: 1,
          label: "Station 1 · Warm-Up",
          lines: [
            "1234567890 1234567890 1234567890",
            "a1 s2 d3 f4 j7 k8 l9 ;0 f5 j6"
          ]
        },
        {
          id: 2,
          label: "Station 2 · Practice",
          lines: [
            "I have 3 cats, 2 dogs, and 10 fish.",
            "My team won 9 games and lost 1."
          ]
        },
        {
          id: 3,
          label: "Station 3 · 1-Minute Test",
          isTimedTest: true,
          durationSec: 60,
          lines: [
            "On May 5, we had 28 kids at school.",
            "I scored 90 marks and won 1 prize!",
            "A year has 12 months. A week has 7 days.",
            "Quick foxes jump over 13 lazy dogs."
          ]
        }
      ]
    }
  ];

  // Reference guides directly from the journal
  const GUIDES = {
    posture: [
      {
        step: "01",
        title: "Feet Flat",
        text: "Both feet on the floor. Use a footrest or a sturdy box if they don't reach."
      },
      {
        step: "02",
        title: "Back Tall",
        text: "Sit back in the chair with a straight back. Let your shoulders relax."
      },
      {
        step: "03",
        title: "Hands Ready",
        text: "Elbows bent like an L. Wrists float above the keys, not pressed on the desk."
      },
      {
        step: "04",
        title: "Eyes Up",
        text: "Screen at eye level, about an arm's length away. Eyes on the screen, not the keys!"
      }
    ],
    homePosition: [
      { key: "A", finger: "Left Pinky", group: "pinky" },
      { key: "S", finger: "Left Ring", group: "ring" },
      { key: "D", finger: "Left Middle", group: "middle" },
      { key: "F", finger: "Left Index (Bump)", group: "index", bump: true },
      { key: "Space", finger: "Thumbs Hover", group: "thumb" },
      { key: "J", finger: "Right Index (Bump)", group: "index", bump: true },
      { key: "K", finger: "Right Middle", group: "middle" },
      { key: "L", finger: "Right Ring", group: "ring" },
      { key: ";", finger: "Right Pinky", group: "pinky" }
    ],
    goldenRules: [
      "Eyes on the screen. Never peek at the keys!",
      "Accuracy first, speed later. Fast and wrong is just wrong.",
      "Every finger has its own keys. After each key, go back home.",
      "Keep a steady rhythm: tap, tap, tap. Don't bang the keys.",
      "A little every day beats a lot once a week. Stop when you're tired."
    ],
    routine: [
      { mins: "3 min", label: "Warm-Up", detail: "Wake up your fingers with steady drills." },
      { mins: "6 min", label: "Practice", detail: "Type real words and focus on accuracy." },
      { mins: "4 min", label: "Challenge", detail: "Complete sentences or the 1-minute test." },
      { mins: "2 min", label: "Check & Log", detail: "Review your habits, stars, and progress report." }
    ],
    grownUpCorner: [
      "10 to 15 focused minutes a day beat an hour once a week. Stop on a good note.",
      "Praise accuracy and effort, not speed. Speed arrives naturally on its own.",
      "A rest day after each Day 6 Champion Test is part of the 5-week plan."
    ],
    habits: [
      { id: "eyes", label: "Eyes stayed on the screen — no peeking!" },
      { id: "home", label: "Fingers returned to the home row after every key" },
      { id: "steady", label: "Slow and correct beat fast and messy" }
    ],
    oneMinuteTestRules: [
      "The 1-minute timer starts automatically on your very first keypress.",
      "If you make a mistake, tap Backspace once and fix it before moving on.",
      "Accuracy % = (characters typed cleanly ÷ total keystrokes) × 100 — aim for 90%+!"
    ]
  };

  function getLessonByKey(dayKey) {
    return LESSONS.find((l) => l.dayKey === dayKey) || LESSONS[0];
  }

  function getLessonIndex(dayKey) {
    const idx = LESSONS.findIndex((l) => l.dayKey === dayKey);
    return idx >= 0 ? idx : 0;
  }

  function getWeekInfo(weekNum) {
    return WEEKS.find((w) => w.week === Number(weekNum)) || WEEKS[0];
  }

  /**
   * Computes mastery state ('new', 'learned', 'upcoming') for every key code
   * at a given lesson index, matching the journal's visual legend.
   */
  function getKeyMasteryMap(dayKey) {
    const idx = getLessonIndex(dayKey);
    const current = LESSONS[idx];
    const newSet = new Set(current.newKeyCodes || []);
    const learnedSet = new Set(["Space"]);

    for (let i = 0; i < idx; i += 1) {
      (LESSONS[i].newKeyCodes || []).forEach((code) => learnedSet.add(code));
    }

    const map = {};
    KEYBOARD_ROWS.forEach((row) => {
      row.forEach((k) => {
        if (newSet.has(k.code)) {
          map[k.code] = "new";
        } else if (learnedSet.has(k.code)) {
          map[k.code] = "learned";
        } else {
          map[k.code] = "upcoming";
        }
      });
    });
    return map;
  }

  /**
   * Builds a custom practice drill targeting the student's weakest keys
   * from their recorded key telemetry.
   */
  function buildWeakKeysLesson(weakChars) {
    const chars = (weakChars || [])
      .map((c) => String(c))
      .filter((c) => c.length === 1 && c !== " ")
      .slice(0, 6);
    const active = chars.length > 0 ? chars : ["f", "j", "d", "k"];
    const line1 = active.map((c) => `${c}${c} ${c}${c}${c}`).join(" ");
    const pairs = [];
    for (let i = 0; i < active.length; i += 1) {
      const a = active[i];
      const b = active[(i + 1) % active.length];
      pairs.push(`${a}${b}${a}`, `${b}${a}${b}`, `${a}${a}${b}`);
    }
    const line2 = pairs.slice(0, 10).join(" ");
    const line3 = pairs.slice(2, 12).reverse().join(" ");

    return {
      dayKey: "CUSTOM-WEAK",
      week: 0,
      day: 0,
      isCustom: true,
      title: "Weak Keys Booster Drill",
      focusKeys: active.map((c) => c.toUpperCase()).join(", "),
      newKeyCodes: active
        .map((c) => (CHAR_KEY_MAP[c] ? CHAR_KEY_MAP[c].code : null))
        .filter(Boolean),
      tip: "These are the keys where you made the most slips recently. Slow down, feel the reach, and return home!",
      stations: [
        {
          id: 1,
          label: "Targeted Accuracy Drill",
          lines: [line1, line2, line3]
        }
      ]
    };
  }

  global.SuperTypistCurriculum = {
    FINGER_GROUPS,
    KEYBOARD_ROWS,
    CHAR_KEY_MAP,
    WEEKS,
    LESSONS,
    GUIDES,
    getLessonByKey,
    getLessonIndex,
    getWeekInfo,
    getKeyMasteryMap,
    buildWeakKeysLesson
  };
})(window);
