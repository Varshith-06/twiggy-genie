import { Genie } from "@/components/Genie";
import { Welcome } from "@/components/Welcome";
import { ALLERGENS, CITIES } from "@/lib/profile";
import { currentUser } from "@/lib/session";

export default async function Home() {
  const user = await currentUser();
  if (user) return <Genie user={{ id: user.id, name: user.name, city: user.city, diet: user.diet, allergens: user.allergens }} />;
  const cities = Object.fromEntries(Object.entries(CITIES).map(([c, areas]) => [c, areas.map((a) => a.name)]));
  return <Welcome cities={cities} allergens={[...ALLERGENS]} />;
}
