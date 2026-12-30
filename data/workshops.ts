const testers = [
  "50e26b2b-b052-4c6b-aba3-f96a90bad228",
  "b606a4f6-c9df-4e10-b1d6-b3c415c77875",
];
const regions = {
  "Greater Accra":
    "Accra|Tema|Kaneshie|Amasaman|Madina|Ablekuma|East Legon|Osu|Dansoman|Nungua|Teshie|Adenta|Ashaiman|Spintex|Lapaz|Achimota|Weija|Dome|Pokuase|Kokomlemle",
  Central: "Kasoa|Cape Coast|Winneba",
  Ashanti: "Kumasi|Obuasi",
  Eastern: "Koforidua|Nkawkaw",
  Western: "Takoradi|Tarkwa",
  "Western North": "Sefwi Wiawso|Bibiani",
  Bono: "Sunyani|Berekum",
  "Bono East": "Techiman|Kintampo",
  Ahafo: "Goaso|Bechem",
  Volta: "Ho|Hohoe",
  Oti: "Dambai|Jasikan",
  Northern: "Tamale|Yendi",
  "North East": "Nalerigu|Walewale",
  Savannah: "Damongo|Bole",
  "Upper East": "Bolgatanga|Bawku",
  "Upper West": "Wa|Lawra",
};
const names =
  "Ama Kwame Akosua Kofi Abena Kojo Yaa Kwesi Amina Esi Nana Selorm Sena Naa Efua Akua Adjoa Fiifi Kweku Mavis Abdul Fatima Ibrahim Afia Mawuli Kwaku Maame Daniel Joseph Lydia Rashid Mariama".split(
    " ",
  );
const families =
  "Mensah Ofori Asante Owusu Addo Boateng Tetteh Amponsah Badu Quaye Adjei Antwi Amoah Osei Agyeman Lamptey Appiah".split(
    " ",
  );
const specialties = [
  "Screen replacement",
  "Battery replacement",
  "Laptop repair",
  "Charging port repair",
  "Tablet repair",
  "Water damage",
  "Speaker repair",
  "Camera repair",
];
export function workshops(uid?: string | null) {
  if (!uid || !testers.includes(uid)) return [];
  return Object.entries(regions)
    .flatMap(([region, areas]) =>
      areas.split("|").map((area) => area + ", " + region),
    )
    .map((service_area, i) => ({
      user_id: testers.find((id) => id !== uid),
      listing: i + 1,
      service_area,
      business_name:
        names[i % names.length] + " " + families[i % families.length],
      services: [specialties[i % 8], specialties[(i + 3) % 8], "Diagnostics"],
    }));
}
