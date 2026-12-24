// City & Shop Menu Data — Mandhi Space
export const CITIES = {
  cherpulassery: {
    id: "cherpulassery",
    name: "Cherpulassery",
    boardText: "CHERPULASSERY",
    openShop: {
      id: "emirates",
      name: "Emirates Mandhi",
      boardText: "EMIRATES MANDHI",
      welcomeText: "Welcome to Emirates Mandhi"
    },
    comingSoonShops: [
      "Nahari Mandhi",
      "Arabian Majlis"
    ],
    menu: {
      shopName: "Emirates Mandhi",
      location: "Cherpulassery",
      dineInNote: "Unlimited Rice Available for Dine-In!",
      categories: [
        {
          name: "Yemeni Chicken Mandi",
          items: [
            { name: "Chicken Mandi", prices: { Q: 200, H: 380, F: 720 } },
            { name: "Chicken Madfoon Mandi", prices: { Q: 240, H: 450, F: 850 } }
          ]
        },
        {
          name: "Shawaya Mandi",
          items: [
            { name: "Shawaya Mandi", prices: { Q: 230, H: 440, F: 840 } },
            { name: "Masala Shawaya Mandi", prices: { Q: 250, H: 480, F: 890 } }
          ]
        },
        {
          name: "Charcoal Chicken Mandi",
          items: [
            { name: "Arabic Alfaham Mandi", prices: { Q: 230, H: 440, F: 840 } },
            { name: "Pepper Spicy Mandi", prices: { Q: 240, H: 450, F: 850 } },
            { name: "Schezwan Mandi", prices: { Q: 250, H: 480, F: 890 } },
            { name: "Peri-Peri Spicy Mandi", prices: { Q: 250, H: 480, F: 890 } },
            { name: "Mexican Spicy Mandi", prices: { Q: 250, H: 480, F: 890 } },
            { name: "Honey Chilli Mandi", prices: { Q: 270, H: 500, F: 920 } }
          ]
        }
      ]
    }
  },
  perinthalmanna: {
    id: "perinthalmanna",
    name: "Perinthalmanna",
    boardText: "PERINTHALMANNA",
    openShop: {
      id: "naqashi",
      name: "Naqashi Mandhi",
      boardText: "NAQASHI MANDHI",
      welcomeText: "Welcome to Naqashi Mandhi"
    },
    comingSoonShops: [
      "Nahdi Kuzhimandhi",
      "Midway Kuzhimandhi"
    ],
    menu: {
      shopName: "Naqashi Mandhi",
      location: "Perinthalmanna",
      dineInNote: "Unlimited Rice Available for Dine-In!",
      categories: [
        {
          name: "Chicken Mandi Variety",
          items: [
            { name: "Normal Chicken Mandi", prices: { Q: 210, H: 410, F: 750 } },
            { name: "Madfoon Chicken Mandi", prices: { Q: 250, H: 400, F: 790 } },
            { name: "Normal Al Faham Mandi", prices: { Q: 250, H: 460, F: 890 } },
            { name: "Masala Shawaya Mandi", prices: { Q: 250, H: 460, F: 890 } },
            { name: "Honey Chilly Shaway Mandi", prices: { Q: 260, H: 510, F: 940 } },
            { name: "Eri Peri Shaway Mandi", prices: { Q: 260, H: 510, F: 940 } },
            { name: "Eri Peri Al Faham Mandi", prices: { Q: 270, H: 520, F: 970 } },
            { name: "Honey Chilly Al Faham", prices: { Q: 270, H: 520, F: 970 } },
            { name: "Al Macsa", prices: { Q: 300, H: 550, F: 1050 } },
            { name: "Juicy Tavuk", prices: { Q: 300, H: 580, F: 1100 } },
            { name: "Creamy IFFA Chicken", prices: { Q: 330, H: 550, F: 1050 } }
          ]
        }
      ]
    }
  }
};

// Backwards-compatible default export
export const EMAARAT_MENU = CITIES.cherpulassery.menu;
