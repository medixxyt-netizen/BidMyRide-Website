/* =====================================================================
   BidMyRide – vehicle data
   ---------------------------------------------------------------------
   Every listing lives here. The detail page (vehicle.html?id=<id>)
   reads this list, so adding a car = adding one object below.

   Fields
     id            unique, used in the URL: vehicle.html?id=<id>
     title         "1993 Mazda RX-7 FD"
     subtitle      short one-line summary under the title
     location      shown on cards and in the stats box
     featured      true -> "FEATURED" tag on cards
     noReserve     true -> "NO RESERVE" tag on cards
     endsAt        auction end time (ISO date string, include timezone)
     currentBid    starting bid in USD. Once bids exist, the highest
                   bid in `activity` is shown instead.
     seller        (optional) the seller's profile name. Their comments
                   get a "Seller" badge.
     activity      (optional) existing bids and comments, shown in the
                   "Comments & Bids" section. Bid/comment counts are
                   counted from this list automatically.
                     { id, type: "bid", user, amount, time }
                     { id, type: "comment", user, text, time,
                       question?: true,      -> "Question" badge
                       replyTo?: "<id>" }    -> shown as a reply
     photos        image paths. photos[0] is the big photo. The next 8
                   fill the grid; if there are more, the 8th tile shows
                   "+N". Any number of photos is fine.
     videos        up to 8. Each: { src, poster?, title? }
                   src can be a video file (.mp4/.webm) or a YouTube link.
     details       the write-up. Each block: { title, text?, items?, sub? }
                   sub: true renders it as a smaller sub-heading
                   (e.g. "Powertrain" under "Modifications").
     facts         [label, value] pairs for the "Live Auction Stats" box

   Shortcut: photoSet("my-car-id", 15) lists
   public/vehicles/my-car-id/01.jpg ... 15.jpg, so you can just drop
   numbered photos into that folder.
   ===================================================================== */

function photoSet(id, count) {
  var list = [];
  for (var i = 1; i <= count; i++) {
    list.push("public/vehicles/" + id + "/" + (i < 10 ? "0" : "") + i + ".jpg");
  }
  return list;
}

window.VEHICLES = [
  {
    id: "mazda-rx7-fd",
    title: "1993 Mazda RX-7 FD",
    subtitle: "5-Speed Manual, 79k Miles, Mild Street Port Engine Build, Single Turbo Kit",
    location: "Franklin, TN 37064",
    featured: true,
    noReserve: false,
    endsAt: "2026-12-01T19:00:00-06:00",
    currentBid: 15000,
    seller: "rotary_red",
    activity: [
      { id: "rx7-b1", type: "bid", user: "boost_junkie", amount: 15000, time: "2026-11-23T10:05:00-06:00" },
      { id: "rx7-c1", type: "comment", user: "fd3s_fan", question: true, time: "2026-11-23T15:12:00-06:00",
        text: "Beautiful example. Has the engine had a compression test since the rebuild?" },
      { id: "rx7-c2", type: "comment", user: "rotary_red", replyTo: "rx7-c1", time: "2026-11-23T16:40:00-06:00",
        text: "Yes, tested last month and all faces are within spec. The results are in the gallery." },
      { id: "rx7-b2", type: "bid", user: "fd3s_fan", amount: 17500, time: "2026-11-24T09:30:00-06:00" },
      { id: "rx7-c3", type: "comment", user: "jdm_collector", question: true, time: "2026-11-24T11:02:00-06:00",
        text: "Who did the tune, and is there a dyno sheet?" },
      { id: "rx7-b3", type: "bid", user: "jdm_collector", amount: 19250, time: "2026-11-24T20:18:00-06:00" },
      { id: "rx7-c4", type: "comment", user: "miata_mike", time: "2026-11-25T08:15:00-06:00",
        text: "Vintage Red on an FD is the best combo. Good luck to the bidders!" },
      { id: "rx7-b4", type: "bid", user: "boost_junkie", amount: 20500, time: "2026-11-25T21:47:00-06:00" }
    ],
    photos: [
      "public/external/image21026-mogl-300h.png",
      "public/external/image31026-tzd8-200h.png",
      "public/external/image41026-qfpi-200h.png",
      "public/external/image51026-69d3-200h.png",
      "public/external/image61026-bvt-200h.png",
      "public/vehicles/mazda-rx7-fd/06.jpg",
      "public/vehicles/mazda-rx7-fd/07.jpg",
      "public/vehicles/mazda-rx7-fd/08.jpg",
      "public/vehicles/mazda-rx7-fd/09.jpg",
      "public/vehicles/mazda-rx7-fd/10.jpg",
      "public/vehicles/mazda-rx7-fd/11.jpg",
      "public/vehicles/mazda-rx7-fd/12.jpg",
      "public/vehicles/mazda-rx7-fd/13.jpg",
      "public/vehicles/mazda-rx7-fd/14.jpg",
      "public/vehicles/mazda-rx7-fd/15.jpg",
      "public/vehicles/mazda-rx7-fd/16.jpg",
      "public/vehicles/mazda-rx7-fd/17.jpg",
      "public/vehicles/mazda-rx7-fd/18.jpg",
      "public/vehicles/mazda-rx7-fd/19.jpg",
      "public/vehicles/mazda-rx7-fd/20.jpg",
      "public/vehicles/mazda-rx7-fd/21.jpg",
      "public/vehicles/mazda-rx7-fd/22.jpg",
      "public/vehicles/mazda-rx7-fd/23.jpg"
    ],
    videos: [
      { src: "public/vehicles/mazda-rx7-fd/walkaround.mp4", title: "Walkaround" },
      { src: "public/vehicles/mazda-rx7-fd/cold-start.mp4", title: "Cold start" },
      { src: "public/vehicles/mazda-rx7-fd/driving.mp4", title: "Driving" },
      { src: "public/vehicles/mazda-rx7-fd/undercarriage.mp4", title: "Undercarriage" }
      // YouTube works too: { src: "https://www.youtube.com/watch?v=VIDEO_ID", title: "Dyno run" }
    ],
    details: [
      {
        title: "Highlights",
        text: "This 1993 Mazda RX-7 is finished in Vintage Red over a tan interior and is powered by a rebuilt 13B-REW rotary with a mild street port and a single-turbo conversion.",
        items: [
          "The desirable 5-speed manual transmission; the odometer shows approximately 79,600 miles.",
          "Offered with a clean Carfax vehicle history report.",
          "Modifications reported by the seller include a rebuilt engine with a mild street port, a single-turbo kit with a BorgWarner EFR turbocharger, a standalone ECU, upgraded fuel system and Tein coilovers.",
          "Factory equipment includes 16-inch wheels, pop-up headlights, a sunroof, leather upholstery and cruise control.",
          "The seller states the car was serviced and inspected ahead of the sale; documentation is included."
        ]
      },
      {
        title: "Equipment",
        text: "Notable factory equipment reported by the seller includes:",
        items: ["16-inch wheels", "Pop-up headlights", "Sunroof", "Leather upholstery", "Cruise control", "Bose acoustic wave sound system"]
      },
      { title: "Modifications", text: "Modifications reported by the seller include:" },
      {
        title: "Powertrain",
        sub: true,
        items: [
          "Rebuilt engine with a mild street port",
          "Single-turbo kit with a BorgWarner EFR 8374 turbocharger",
          "Standalone engine management",
          "Upgraded fuel pump and 1000cc/1600cc injectors",
          "Front-mount intercooler and silicone coolant hoses",
          "3-inch turbo-back exhaust"
        ]
      },
      {
        title: "Suspension & Brakes",
        sub: true,
        items: ["Tein coilovers", "Polyurethane bushings", "Stainless steel brake lines"]
      },
      {
        title: "Interior",
        sub: true,
        items: ["Aftermarket boost, oil pressure and AFR gauges", "Short shifter"]
      },
      {
        title: "Known Flaws",
        items: [
          "Stone chips on the front bumper and hood",
          "Wear on the driver's seat bolster",
          "Dashboard warning light for the cruise control"
        ]
      },
      {
        title: "Recent Service History",
        text: "The seller reports the following service in the last 1,000 miles: oil and filter change, new spark plugs and coolant flush."
      },
      {
        title: "Other Items Included in Sale",
        items: ["2 keys", "Spare parts", "Car cover", "Service records"]
      },
      {
        title: "Ownership History",
        text: "The seller purchased this Mazda in 2018 and has added approximately 11,000 miles since."
      },
      {
        title: "Seller Notes",
        items: [
          "Due to the modifications performed, this RX-7 may not pass emissions testing in some states. It is the buyer's responsibility to confirm local requirements before bidding.",
          "Compression test results are provided in the gallery."
        ]
      }
    ],
    facts: [
      ["Seller", "rotary_red"],
      ["Location", "Franklin, TN 37064"],
      ["Mileage", "79,600"],
      ["Engine", "1.3L Twin-Rotor (13B-REW)"],
      ["Transmission", "5-Speed Manual"],
      ["Drivetrain", "RWD"],
      ["Exterior", "Vintage Red"],
      ["Interior", "Tan"],
      ["Title", "Clean (TN)"]
    ]
  },

  {
    id: "lexus-lx470",
    title: "2004 Lexus LX 470",
    subtitle: "2UZ-FE V8, 4WD, Timing Belt Replaced, Southern-Owned, Unmodified",
    location: "Franklin, TN 37064",
    featured: true,
    noReserve: false,
    endsAt: "2026-11-28T18:30:00-06:00",
    currentBid: 20500,
    photos: [
      "public/external/image71026-res-200h.png",
      "public/external/image71026-cw9v-200h.png"
    ],
    videos: [],
    details: [
      {
        title: "Highlights",
        text: "This 2004 Lexus LX 470 is a Southern-owned, unmodified example powered by the 4.7-liter 2UZ-FE V8 with full-time four-wheel drive.",
        items: [
          "Timing belt and water pump recently replaced.",
          "Unmodified and offered from Southern ownership.",
          "Factory equipment includes adjustable height control, leather upholstery and a power moonroof."
        ]
      },
      {
        title: "Equipment",
        items: ["Adjustable height control", "Third-row seating", "Power moonroof", "Heated front seats"]
      }
    ],
    facts: [
      ["Location", "Franklin, TN 37064"],
      ["Engine", "4.7L V8 (2UZ-FE)"],
      ["Drivetrain", "4WD"],
      ["Title", "Clean"]
    ]
  },

  {
    id: "bmw-m5-stroker",
    title: "2008 BMW M5 5.5 Stroker S85 V8 Swap",
    subtitle: "1 Owner, Numerous Modifications, $7,500+ in Recent Service",
    location: "Franklin, TN 37064",
    featured: true,
    noReserve: false,
    endsAt: "2026-11-29T20:00:00-06:00",
    currentBid: 20500,
    photos: [
      "public/external/image81026-eydx-200h.png",
      "public/external/image81026-vm8-200h.png"
    ],
    videos: [],
    details: [
      {
        title: "Highlights",
        text: "This one-owner 2008 BMW M5 has been fitted with a 5.5-liter stroker S85 V8 swap and has received more than $7,500 in recent service.",
        items: ["One owner from new.", "Numerous modifications, detailed below.", "$7,500+ in recent service, with records."]
      }
    ],
    facts: [
      ["Location", "Franklin, TN 37064"],
      ["Owners", "1"],
      ["Title", "Clean"]
    ]
  },

  {
    id: "toyota-gr-corolla",
    title: "2023 Toyota GR Corolla Circuit Edition",
    subtitle: "6-Speed Manual, Turbocharged 3-Cylinder, AWD, XClutch Stage 1 Clutch",
    location: "Franklin, TN 37064",
    featured: false,
    noReserve: false,
    endsAt: "2026-11-30T17:45:00-06:00",
    currentBid: 20500,
    photos: [
      "public/external/image91026-i54j-200h.png",
      "public/external/image91026-cja-200h.png"
    ],
    videos: [],
    details: [
      {
        title: "Highlights",
        text: "This 2023 Toyota GR Corolla Circuit Edition pairs the turbocharged 1.6-liter three-cylinder with a 6-speed manual and GR-Four all-wheel drive.",
        items: ["XClutch Stage 1 clutch installed.", "Circuit Edition forged carbon roof and front Torsen limited-slip differential."]
      }
    ],
    facts: [
      ["Location", "Franklin, TN 37064"],
      ["Transmission", "6-Speed Manual"],
      ["Drivetrain", "AWD"]
    ]
  },

  {
    id: "bmw-m3-turbo",
    title: "1998 BMW M3 Coupe Turbo M52 I6 Swap",
    subtitle: "Dyno-Verified 808 whp, 5-Speed Manual, Alpine White",
    location: "Franklin, TN 37064",
    featured: false,
    noReserve: false,
    endsAt: "2026-12-02T19:15:00-06:00",
    currentBid: 20500,
    photos: [
      "public/external/image101026-ryxg-200h.png",
      "public/external/image101026-pv1-200h.png"
    ],
    videos: [],
    details: [
      {
        title: "Highlights",
        text: "This 1998 BMW M3 coupe is finished in Alpine White and powered by a turbocharged M52 inline-six producing a dyno-verified 808 horsepower at the wheels.",
        items: ["Dyno sheet included.", "5-speed manual transmission."]
      }
    ],
    facts: [
      ["Location", "Franklin, TN 37064"],
      ["Exterior", "Alpine White"],
      ["Transmission", "5-Speed Manual"]
    ]
  },

  /* ---------------- More listings (sample data – replace with real cars) ---------------- */

  {
    id: "porsche-911-carrera-s-2015",
    title: "2015 Porsche 911 Carrera S",
    subtitle: "7-Speed Manual, Sport Chrono Package, 32k Miles",
    location: "Scottsdale, AZ 85251",
    featured: true, noReserve: false,
    endsAt: "2026-11-27T16:30:00-06:00",
    currentBid: 74500,
    photos: photoSet("porsche-911-carrera-s-2015", 24),
    videos: [],
    details: [{ title: "Highlights", text: "This 2015 Porsche 911 Carrera S is equipped with the 7-speed manual transmission and the Sport Chrono Package.", items: ["Approximately 32,000 miles shown.", "Clean title.", "Recent service records included."] }],
    facts: [["Location", "Scottsdale, AZ 85251"], ["Mileage", "32,000"], ["Transmission", "7-Speed Manual"], ["Drivetrain", "RWD"]]
  },
  {
    id: "honda-s2000-2002",
    title: "2002 Honda S2000",
    subtitle: "6-Speed Manual, 41k Miles, Unmodified, California-Owned",
    location: "San Diego, CA 92101",
    featured: false, noReserve: false,
    endsAt: "2026-11-27T19:15:00-06:00",
    currentBid: 15000,
    seller: "ap1_owner",
    activity: [
      { id: "s2k-b1", type: "bid", user: "vtec_kicked", amount: 15000, time: "2026-11-21T12:00:00-06:00" },
      { id: "s2k-c1", type: "comment", user: "roadster_ray", question: true, time: "2026-11-21T14:30:00-06:00",
        text: "Any tears or cloudiness in the soft top window?" },
      { id: "s2k-c2", type: "comment", user: "ap1_owner", replyTo: "s2k-c1", time: "2026-11-21T17:05:00-06:00",
        text: "No tears. The glass window is clear and the top was replaced in 2021." },
      { id: "s2k-b2", type: "bid", user: "roadster_ray", amount: 18000, time: "2026-11-22T09:45:00-06:00" },
      { id: "s2k-b3", type: "bid", user: "vtec_kicked", amount: 20250, time: "2026-11-23T19:20:00-06:00" },
      { id: "s2k-c3", type: "comment", user: "track_day_tom", time: "2026-11-24T10:10:00-06:00",
        text: "Unmodified AP1s are getting hard to find. This one looks really clean." },
      { id: "s2k-b4", type: "bid", user: "track_day_tom", amount: 21750, time: "2026-11-25T18:35:00-06:00" }
    ],
    photos: photoSet("honda-s2000-2002", 18),
    videos: [],
    details: [{ title: "Highlights", text: "This unmodified 2002 Honda S2000 has spent its life in California and shows approximately 41,000 miles.", items: ["6-speed manual transmission.", "Soft top in good condition.", "Two keys included."] }],
    facts: [["Location", "San Diego, CA 92101"], ["Mileage", "41,000"], ["Transmission", "6-Speed Manual"]]
  },
  {
    id: "toyota-supra-turbo-1995",
    title: "1995 Toyota Supra Turbo",
    subtitle: "6-Speed Manual, Targa Top, Single Turbo Conversion",
    location: "Houston, TX 77002",
    featured: true, noReserve: false,
    endsAt: "2026-11-28T14:00:00-06:00",
    currentBid: 88000,
    photos: photoSet("toyota-supra-turbo-1995", 30),
    videos: [],
    details: [{ title: "Highlights", text: "This 1995 Toyota Supra Turbo has the 6-speed manual transmission, a removable targa top and a single-turbo conversion.", items: ["Single-turbo conversion with supporting modifications.", "Targa top.", "Dyno sheet available."] }],
    facts: [["Location", "Houston, TX 77002"], ["Transmission", "6-Speed Manual"], ["Drivetrain", "RWD"]]
  },
  {
    id: "ford-mustang-gt-2019",
    title: "2019 Ford Mustang GT",
    subtitle: "6-Speed Manual, Performance Pack 1, 18k Miles",
    location: "Charlotte, NC 28202",
    featured: false, noReserve: false,
    endsAt: "2026-11-28T17:45:00-06:00",
    currentBid: 27250,
    photos: photoSet("ford-mustang-gt-2019", 16),
    videos: [],
    details: [{ title: "Highlights", text: "This 2019 Ford Mustang GT is equipped with the 5.0-liter V8, a 6-speed manual and Performance Pack 1.", items: ["Approximately 18,000 miles.", "Unmodified.", "Single owner."] }],
    facts: [["Location", "Charlotte, NC 28202"], ["Mileage", "18,000"], ["Transmission", "6-Speed Manual"]]
  },
  {
    id: "subaru-wrx-sti-2006",
    title: "2006 Subaru Impreza WRX STI",
    subtitle: "6-Speed Manual, AWD, Cobb Accessport, 64k Miles",
    location: "Denver, CO 80202",
    featured: false, noReserve: false,
    endsAt: "2026-11-28T20:30:00-06:00",
    currentBid: 19500,
    photos: photoSet("subaru-wrx-sti-2006", 20),
    videos: [],
    details: [{ title: "Highlights", text: "This 2006 Subaru Impreza WRX STI pairs a turbocharged flat-four with a 6-speed manual and all-wheel drive.", items: ["Cobb Accessport.", "Approximately 64,000 miles.", "Timing belt service records included."] }],
    facts: [["Location", "Denver, CO 80202"], ["Mileage", "64,000"], ["Drivetrain", "AWD"]]
  },
  {
    id: "nissan-240sx-1991",
    title: "1991 Nissan 240SX Hatchback",
    subtitle: "KA24DE, 5-Speed Manual, Coilovers, Clean Title",
    location: "Portland, OR 97201",
    featured: false, noReserve: false,
    endsAt: "2026-11-29T13:00:00-06:00",
    currentBid: 11200,
    photos: photoSet("nissan-240sx-1991", 14),
    videos: [],
    details: [{ title: "Highlights", text: "This 1991 Nissan 240SX hatchback is powered by the KA24DE and shifts through a 5-speed manual.", items: ["Coilover suspension.", "Clean title.", "Rust-free underside per the seller."] }],
    facts: [["Location", "Portland, OR 97201"], ["Transmission", "5-Speed Manual"], ["Drivetrain", "RWD"]]
  },
  {
    id: "chevrolet-corvette-grand-sport-2017",
    title: "2017 Chevrolet Corvette Grand Sport",
    subtitle: "7-Speed Manual, 2LT, 22k Miles",
    location: "Detroit, MI 48226",
    featured: true, noReserve: false,
    endsAt: "2026-11-29T15:30:00-06:00",
    currentBid: 52000,
    photos: photoSet("chevrolet-corvette-grand-sport-2017", 22),
    videos: [],
    details: [{ title: "Highlights", text: "This 2017 Chevrolet Corvette Grand Sport is a 2LT example with the 7-speed manual transmission.", items: ["Approximately 22,000 miles.", "Removable roof panel.", "Clean Carfax report."] }],
    facts: [["Location", "Detroit, MI 48226"], ["Mileage", "22,000"], ["Transmission", "7-Speed Manual"]]
  },
  {
    id: "lexus-is-f-2010",
    title: "2010 Lexus IS F",
    subtitle: "5.0L V8, 49k Miles, Single Owner",
    location: "Atlanta, GA 30303",
    featured: false, noReserve: false,
    endsAt: "2026-11-29T18:00:00-06:00",
    currentBid: 24750,
    photos: photoSet("lexus-is-f-2010", 16),
    videos: [],
    details: [{ title: "Highlights", text: "This single-owner 2010 Lexus IS F is powered by a 5.0-liter V8 and shows approximately 49,000 miles.", items: ["One owner from new.", "Dealer service history.", "Unmodified."] }],
    facts: [["Location", "Atlanta, GA 30303"], ["Mileage", "49,000"], ["Owners", "1"]]
  },
  {
    id: "mazda-rx8-2004",
    title: "2004 Mazda RX-8",
    subtitle: "6-Speed Manual, Rebuilt Engine, 58k Miles",
    location: "Tampa, FL 33602",
    featured: false, noReserve: false,
    endsAt: "2026-11-30T12:15:00-06:00",
    currentBid: 6400,
    photos: photoSet("mazda-rx8-2004", 15),
    videos: [],
    details: [{ title: "Highlights", text: "This 2004 Mazda RX-8 has a rebuilt Renesis rotary engine and the 6-speed manual transmission.", items: ["Engine rebuild receipts included.", "Approximately 58,000 miles on the chassis."] }],
    facts: [["Location", "Tampa, FL 33602"], ["Mileage", "58,000"], ["Transmission", "6-Speed Manual"]]
  },
  {
    id: "bmw-135i-2012",
    title: "2012 BMW 135i Coupe",
    subtitle: "6-Speed Manual, N55 Turbo I6, M Sport Package",
    location: "Chicago, IL 60601",
    featured: false, noReserve: false,
    endsAt: "2026-11-30T15:45:00-06:00",
    currentBid: 15250,
    photos: photoSet("bmw-135i-2012", 18),
    videos: [],
    details: [{ title: "Highlights", text: "This 2012 BMW 135i coupe is powered by the turbocharged N55 inline-six with a 6-speed manual.", items: ["M Sport Package.", "Recent brake service.", "Clean title."] }],
    facts: [["Location", "Chicago, IL 60601"], ["Transmission", "6-Speed Manual"], ["Drivetrain", "RWD"]]
  },
  {
    id: "jeep-wrangler-sport-1999",
    title: "1999 Jeep Wrangler Sport",
    subtitle: "4.0L I6, 4WD, 3-Inch Lift, Soft Top",
    location: "Salt Lake City, UT 84111",
    featured: false, noReserve: false,
    endsAt: "2026-11-30T19:00:00-06:00",
    currentBid: 9800,
    photos: photoSet("jeep-wrangler-sport-1999", 14),
    videos: [],
    details: [{ title: "Highlights", text: "This 1999 Jeep Wrangler Sport has the 4.0-liter inline-six, four-wheel drive and a 3-inch suspension lift.", items: ["Soft top.", "All-terrain tires.", "Frame inspected by the seller."] }],
    facts: [["Location", "Salt Lake City, UT 84111"], ["Engine", "4.0L I6"], ["Drivetrain", "4WD"]]
  },
  {
    id: "toyota-4runner-trd-pro-2020",
    title: "2020 Toyota 4Runner TRD Pro",
    subtitle: "4.0L V6, 4WD, 26k Miles, Unmodified",
    location: "Austin, TX 78701",
    featured: true, noReserve: false,
    endsAt: "2026-12-01T13:30:00-06:00",
    currentBid: 41000,
    photos: photoSet("toyota-4runner-trd-pro-2020", 20),
    videos: [],
    details: [{ title: "Highlights", text: "This 2020 Toyota 4Runner TRD Pro is unmodified and shows approximately 26,000 miles.", items: ["4.0-liter V6 and four-wheel drive.", "Factory skid plate.", "Clean Carfax report."] }],
    facts: [["Location", "Austin, TX 78701"], ["Mileage", "26,000"], ["Drivetrain", "4WD"]]
  },
  {
    id: "mitsubishi-evo-x-gsr-2008",
    title: "2008 Mitsubishi Lancer Evolution X GSR",
    subtitle: "5-Speed Manual, AWD, 71k Miles",
    location: "Columbus, OH 43215",
    featured: false, noReserve: true,
    endsAt: "2026-12-01T16:00:00-06:00",
    currentBid: 23500,
    photos: photoSet("mitsubishi-evo-x-gsr-2008", 18),
    videos: [],
    details: [{ title: "Highlights", text: "This 2008 Mitsubishi Lancer Evolution X GSR has the 5-speed manual and all-wheel drive.", items: ["Approximately 71,000 miles.", "Mostly stock.", "Service records included."] }],
    facts: [["Location", "Columbus, OH 43215"], ["Mileage", "71,000"], ["Drivetrain", "AWD"]]
  },
  {
    id: "porsche-944-1987",
    title: "1987 Porsche 944",
    subtitle: "2.5L I4, 5-Speed Manual, Recent Timing Belt Service",
    location: "Boston, MA 02108",
    featured: false, noReserve: false,
    endsAt: "2026-12-01T18:45:00-06:00",
    currentBid: 12750,
    photos: photoSet("porsche-944-1987", 20),
    videos: [],
    details: [{ title: "Highlights", text: "This 1987 Porsche 944 is powered by a 2.5-liter inline-four and shifts through a 5-speed manual.", items: ["Timing and balance shaft belts recently serviced.", "Sunroof.", "Clean title."] }],
    facts: [["Location", "Boston, MA 02108"], ["Transmission", "5-Speed Manual"]]
  },
  {
    id: "volkswagen-golf-r-2016",
    title: "2016 Volkswagen Golf R",
    subtitle: "6-Speed Manual, AWD, DCC, 38k Miles",
    location: "Minneapolis, MN 55401",
    featured: false, noReserve: false,
    endsAt: "2026-12-02T12:00:00-06:00",
    currentBid: 22000,
    photos: photoSet("volkswagen-golf-r-2016", 16),
    videos: [],
    details: [{ title: "Highlights", text: "This 2016 Volkswagen Golf R has a 6-speed manual, all-wheel drive and adaptive chassis control.", items: ["Approximately 38,000 miles.", "Unmodified.", "Winter wheels included."] }],
    facts: [["Location", "Minneapolis, MN 55401"], ["Mileage", "38,000"], ["Drivetrain", "AWD"]]
  },
  {
    id: "audi-s5-coupe-2014",
    title: "2014 Audi S5 Coupe",
    subtitle: "3.0T V6, 6-Speed Manual, quattro AWD",
    location: "Seattle, WA 98101",
    featured: false, noReserve: false,
    endsAt: "2026-12-02T15:15:00-06:00",
    currentBid: 18900,
    photos: photoSet("audi-s5-coupe-2014", 17),
    videos: [],
    details: [{ title: "Highlights", text: "This 2014 Audi S5 coupe is powered by a supercharged 3.0-liter V6 with a 6-speed manual and quattro all-wheel drive.", items: ["Manual transmission.", "Recent carbon cleaning.", "Clean title."] }],
    facts: [["Location", "Seattle, WA 98101"], ["Transmission", "6-Speed Manual"], ["Drivetrain", "AWD"]]
  },
  {
    id: "ford-f150-raptor-2011",
    title: "2011 Ford F-150 SVT Raptor",
    subtitle: "6.2L V8, 4WD, SuperCrew, 88k Miles",
    location: "Dallas, TX 75201",
    featured: false, noReserve: false,
    endsAt: "2026-12-02T17:30:00-06:00",
    currentBid: 29500,
    photos: photoSet("ford-f150-raptor-2011", 19),
    videos: [],
    details: [{ title: "Highlights", text: "This 2011 Ford F-150 SVT Raptor SuperCrew is powered by the 6.2-liter V8 with four-wheel drive.", items: ["Approximately 88,000 miles.", "Bed liner.", "Tow package."] }],
    facts: [["Location", "Dallas, TX 75201"], ["Engine", "6.2L V8"], ["Drivetrain", "4WD"]]
  },
  {
    id: "acura-integra-gsr-1997",
    title: "1997 Acura Integra GS-R",
    subtitle: "B18C1, 5-Speed Manual, Original Paint",
    location: "Raleigh, NC 27601",
    featured: false, noReserve: true,
    endsAt: "2026-12-02T20:00:00-06:00",
    currentBid: 100,
    photos: photoSet("acura-integra-gsr-1997", 16),
    videos: [],
    details: [{ title: "Highlights", text: "This 1997 Acura Integra GS-R retains its original paint and B18C1 engine with a 5-speed manual.", items: ["Original paint per the seller.", "Unmodified.", "Owner's manuals included."] }],
    facts: [["Location", "Raleigh, NC 27601"], ["Engine", "1.8L I4 (B18C1)"], ["Transmission", "5-Speed Manual"]]
  },
  {
    id: "honda-civic-type-r-2018",
    title: "2018 Honda Civic Type R",
    subtitle: "6-Speed Manual, 14k Miles, Championship White",
    location: "Los Angeles, CA 90012",
    featured: true, noReserve: false,
    endsAt: "2026-12-03T13:15:00-06:00",
    currentBid: 33000,
    photos: photoSet("honda-civic-type-r-2018", 20),
    videos: [],
    details: [{ title: "Highlights", text: "This 2018 Honda Civic Type R is finished in Championship White and shows approximately 14,000 miles.", items: ["6-speed manual.", "Unmodified.", "Clean Carfax report."] }],
    facts: [["Location", "Los Angeles, CA 90012"], ["Mileage", "14,000"], ["Exterior", "Championship White"]]
  },
  {
    id: "nissan-350z-track-2003",
    title: "2003 Nissan 350Z Track",
    subtitle: "6-Speed Manual, Brembo Brakes, 77k Miles",
    location: "Phoenix, AZ 85004",
    featured: false, noReserve: false,
    endsAt: "2026-12-03T16:30:00-06:00",
    currentBid: 10500,
    photos: photoSet("nissan-350z-track-2003", 15),
    videos: [],
    details: [{ title: "Highlights", text: "This 2003 Nissan 350Z Track has a 6-speed manual and factory Brembo brakes.", items: ["Approximately 77,000 miles.", "Recent clutch replacement.", "Clean title."] }],
    facts: [["Location", "Phoenix, AZ 85004"], ["Mileage", "77,000"], ["Transmission", "6-Speed Manual"]]
  },
  {
    id: "toyota-land-cruiser-fzj80-1993",
    title: "1993 Toyota Land Cruiser FZJ80",
    subtitle: "4.5L I6, Factory Lockers, 4WD",
    location: "Nashville, TN 37203",
    featured: false, noReserve: false,
    endsAt: "2026-12-03T19:00:00-06:00",
    currentBid: 18200,
    photos: photoSet("toyota-land-cruiser-fzj80-1993", 22),
    videos: [],
    details: [{ title: "Highlights", text: "This 1993 Toyota Land Cruiser is powered by the 4.5-liter inline-six and equipped with factory locking differentials.", items: ["Front and rear factory lockers.", "Head gasket replaced.", "Roof rack."] }],
    facts: [["Location", "Nashville, TN 37203"], ["Engine", "4.5L I6"], ["Drivetrain", "4WD"]]
  },
  {
    id: "scion-frs-2013",
    title: "2013 Scion FR-S",
    subtitle: "6-Speed Manual, 39k Miles, Unmodified",
    location: "Kansas City, MO 64105",
    featured: false, noReserve: false,
    endsAt: "2026-12-04T12:45:00-06:00",
    currentBid: 12900,
    photos: photoSet("scion-frs-2013", 14),
    videos: [],
    details: [{ title: "Highlights", text: "This 2013 Scion FR-S has a 6-speed manual and shows approximately 39,000 miles.", items: ["Unmodified.", "Two owners.", "Clean title."] }],
    facts: [["Location", "Kansas City, MO 64105"], ["Mileage", "39,000"], ["Transmission", "6-Speed Manual"]]
  },
  {
    id: "pontiac-g8-gt-2009",
    title: "2009 Pontiac G8 GT",
    subtitle: "6.0L V8, 6-Speed Automatic, 61k Miles",
    location: "Columbus, OH 43215",
    featured: false, noReserve: false,
    endsAt: "2026-12-04T15:00:00-06:00",
    currentBid: 13400,
    photos: photoSet("pontiac-g8-gt-2009", 16),
    videos: [],
    details: [{ title: "Highlights", text: "This 2009 Pontiac G8 GT is powered by a 6.0-liter V8 with a 6-speed automatic.", items: ["Approximately 61,000 miles.", "Sunroof.", "Clean Carfax report."] }],
    facts: [["Location", "Columbus, OH 43215"], ["Engine", "6.0L V8"], ["Drivetrain", "RWD"]]
  },
  {
    id: "chevrolet-c10-1972",
    title: "1972 Chevrolet C10",
    subtitle: "350 V8, Automatic, Restomod, Disc Brake Conversion",
    location: "Las Vegas, NV 89101",
    featured: true, noReserve: false,
    endsAt: "2026-12-04T18:15:00-06:00",
    currentBid: 31500,
    photos: photoSet("chevrolet-c10-1972", 26),
    videos: [],
    details: [{ title: "Highlights", text: "This 1972 Chevrolet C10 restomod is powered by a 350 V8 with an automatic transmission.", items: ["Front disc brake conversion.", "Lowered suspension.", "Refinished paint."] }],
    facts: [["Location", "Las Vegas, NV 89101"], ["Engine", "350 V8"], ["Drivetrain", "RWD"]]
  },
  {
    id: "dodge-challenger-hellcat-2015",
    title: "2015 Dodge Challenger SRT Hellcat",
    subtitle: "6-Speed Manual, Supercharged 6.2L V8, 21k Miles",
    location: "Miami, FL 33130",
    featured: false, noReserve: false,
    endsAt: "2026-12-05T13:00:00-06:00",
    currentBid: 39500,
    photos: photoSet("dodge-challenger-hellcat-2015", 20),
    videos: [],
    details: [{ title: "Highlights", text: "This 2015 Dodge Challenger SRT Hellcat has a supercharged 6.2-liter V8 and a 6-speed manual.", items: ["Approximately 21,000 miles.", "Both key fobs included.", "Unmodified."] }],
    facts: [["Location", "Miami, FL 33130"], ["Mileage", "21,000"], ["Transmission", "6-Speed Manual"]]
  },
  {
    id: "bmw-m-roadster-2001",
    title: "2001 BMW M Roadster",
    subtitle: "S52 I6, 5-Speed Manual, 56k Miles",
    location: "Atlanta, GA 30303",
    featured: false, noReserve: false,
    endsAt: "2026-12-05T16:15:00-06:00",
    currentBid: 17800,
    photos: photoSet("bmw-m-roadster-2001", 18),
    videos: [],
    details: [{ title: "Highlights", text: "This 2001 BMW M Roadster is powered by an inline-six with a 5-speed manual.", items: ["Approximately 56,000 miles.", "Power soft top.", "Clean title."] }],
    facts: [["Location", "Atlanta, GA 30303"], ["Mileage", "56,000"], ["Transmission", "5-Speed Manual"]]
  },
  {
    id: "audi-rs4-2007",
    title: "2007 Audi RS4 Sedan",
    subtitle: "4.2L V8, 6-Speed Manual, quattro AWD",
    location: "Chicago, IL 60601",
    featured: false, noReserve: false,
    endsAt: "2026-12-05T19:30:00-06:00",
    currentBid: 21300,
    photos: photoSet("audi-rs4-2007", 18),
    videos: [],
    details: [{ title: "Highlights", text: "This 2007 Audi RS4 sedan is powered by a high-revving 4.2-liter V8 with a 6-speed manual and quattro all-wheel drive.", items: ["Recent carbon cleaning.", "Service records included."] }],
    facts: [["Location", "Chicago, IL 60601"], ["Engine", "4.2L V8"], ["Drivetrain", "AWD"]]
  },
  {
    id: "ford-bronco-badlands-2021",
    title: "2021 Ford Bronco Badlands",
    subtitle: "4-Door, 2.7L Twin-Turbo V6, 4WD, 9k Miles",
    location: "Denver, CO 80202",
    featured: false, noReserve: false,
    endsAt: "2026-12-06T13:45:00-06:00",
    currentBid: 38000,
    photos: photoSet("ford-bronco-badlands-2021", 20),
    videos: [],
    details: [{ title: "Highlights", text: "This 2021 Ford Bronco Badlands 4-door is powered by a 2.7-liter twin-turbo V6 with four-wheel drive.", items: ["Approximately 9,000 miles.", "Hard top.", "Unmodified."] }],
    facts: [["Location", "Denver, CO 80202"], ["Mileage", "9,000"], ["Drivetrain", "4WD"]]
  },
  {
    id: "mazda-mx5-miata-1990",
    title: "1990 Mazda MX-5 Miata",
    subtitle: "1.6L I4, 5-Speed Manual, Hardtop Included",
    location: "San Diego, CA 92101",
    featured: false, noReserve: false,
    endsAt: "2026-12-06T16:00:00-06:00",
    currentBid: 8200,
    photos: photoSet("mazda-mx5-miata-1990", 15),
    videos: [],
    details: [{ title: "Highlights", text: "This 1990 Mazda MX-5 Miata has a 1.6-liter inline-four and a 5-speed manual, and comes with a removable hardtop.", items: ["Hardtop included.", "Timing belt recently replaced.", "Clean title."] }],
    facts: [["Location", "San Diego, CA 92101"], ["Transmission", "5-Speed Manual"]]
  },
  {
    id: "tesla-model-s-p90d-2016",
    title: "2016 Tesla Model S P90D",
    subtitle: "Dual Motor AWD, Ludicrous Mode, 54k Miles",
    location: "Seattle, WA 98101",
    featured: false, noReserve: false,
    endsAt: "2026-12-06T18:30:00-06:00",
    currentBid: 26500,
    photos: photoSet("tesla-model-s-p90d-2016", 16),
    videos: [],
    details: [{ title: "Highlights", text: "This 2016 Tesla Model S P90D has dual-motor all-wheel drive and Ludicrous Mode.", items: ["Approximately 54,000 miles.", "Battery health report included."] }],
    facts: [["Location", "Seattle, WA 98101"], ["Mileage", "54,000"], ["Drivetrain", "AWD"]]
  },
  {
    id: "mercedes-c63-amg-2012",
    title: "2012 Mercedes-Benz C63 AMG Sedan",
    subtitle: "6.2L V8, 46k Miles, Panoramic Roof",
    location: "Miami, FL 33130",
    featured: false, noReserve: false,
    endsAt: "2026-12-07T13:15:00-06:00",
    currentBid: 25800,
    photos: photoSet("mercedes-c63-amg-2012", 18),
    videos: [],
    details: [{ title: "Highlights", text: "This 2012 Mercedes-Benz C63 AMG sedan is powered by a 6.2-liter V8.", items: ["Approximately 46,000 miles.", "Panoramic roof.", "Dealer service records."] }],
    facts: [["Location", "Miami, FL 33130"], ["Mileage", "46,000"], ["Engine", "6.2L V8"]]
  },
  {
    id: "volvo-v70r-2004",
    title: "2004 Volvo V70 R",
    subtitle: "6-Speed Manual, AWD, Wagon, 92k Miles",
    location: "Boston, MA 02108",
    featured: false, noReserve: false,
    endsAt: "2026-12-07T16:45:00-06:00",
    currentBid: 9900,
    photos: photoSet("volvo-v70r-2004", 15),
    videos: [],
    details: [{ title: "Highlights", text: "This 2004 Volvo V70 R wagon has a turbocharged inline-five, a 6-speed manual and all-wheel drive.", items: ["Approximately 92,000 miles.", "Timing belt recently replaced."] }],
    facts: [["Location", "Boston, MA 02108"], ["Mileage", "92,000"], ["Drivetrain", "AWD"]]
  },
  {
    id: "toyota-pickup-sr5-1985",
    title: "1985 Toyota Pickup SR5",
    subtitle: "22R-E, 4WD, 5-Speed Manual, Solid Front Axle",
    location: "Salt Lake City, UT 84111",
    featured: false, noReserve: false,
    endsAt: "2026-12-07T19:00:00-06:00",
    currentBid: 14600,
    photos: photoSet("toyota-pickup-sr5-1985", 17),
    videos: [],
    details: [{ title: "Highlights", text: "This 1985 Toyota Pickup SR5 is powered by the fuel-injected 22R-E with a 5-speed manual and four-wheel drive.", items: ["Solid front axle.", "Frame in good condition per the seller."] }],
    facts: [["Location", "Salt Lake City, UT 84111"], ["Engine", "2.4L I4 (22R-E)"], ["Drivetrain", "4WD"]]
  },
  {
    id: "alfa-romeo-giulia-quadrifoglio-2019",
    title: "2019 Alfa Romeo Giulia Quadrifoglio",
    subtitle: "2.9L Twin-Turbo V6, 21k Miles, Carbon Seats",
    location: "Los Angeles, CA 90012",
    featured: true, noReserve: false,
    endsAt: "2026-12-08T14:00:00-06:00",
    currentBid: 44000,
    photos: photoSet("alfa-romeo-giulia-quadrifoglio-2019", 22),
    videos: [],
    details: [{ title: "Highlights", text: "This 2019 Alfa Romeo Giulia Quadrifoglio is powered by a 2.9-liter twin-turbo V6.", items: ["Approximately 21,000 miles.", "Carbon fiber seats.", "Clean Carfax report."] }],
    facts: [["Location", "Los Angeles, CA 90012"], ["Mileage", "21,000"], ["Drivetrain", "RWD"]]
  },
  {
    id: "infiniti-g37-coupe-2010",
    title: "2010 Infiniti G37 Coupe",
    subtitle: "6-Speed Manual, Sport Package, 68k Miles",
    location: "Houston, TX 77002",
    featured: false, noReserve: false,
    endsAt: "2026-12-08T17:30:00-06:00",
    currentBid: 9400,
    photos: photoSet("infiniti-g37-coupe-2010", 14),
    videos: [],
    details: [{ title: "Highlights", text: "This 2010 Infiniti G37 coupe has a 6-speed manual and the Sport Package.", items: ["Approximately 68,000 miles.", "Unmodified.", "Clean title."] }],
    facts: [["Location", "Houston, TX 77002"], ["Mileage", "68,000"], ["Transmission", "6-Speed Manual"]]
  }
];
