import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { ProfilePage } from "@/components/ProfilePage";
import { ALLERGENS, CITIES } from "@/lib/profile";
import { currentUser } from "@/lib/session";

export default async function Page() {
  const u = await currentUser();
  if (!u) redirect("/");
  const area = CITIES[u.city].find((a) => a.lat === u.lat && a.lng === u.lng) ?? CITIES[u.city][0];
  const suffix = `, ${area.name}, ${u.city}`;
  return (
    <>
      <Header />
      <ProfilePage
        cities={Object.fromEntries(Object.entries(CITIES).map(([c, a]) => [c, a.map((x) => x.name)]))} allergens={[...ALLERGENS]}
        start={{ diet: u.diet, allergens: u.allergens, city: u.city, area: area.name, budget: u.budget, address: u.address.endsWith(suffix) ? u.address.slice(0, -suffix.length) : u.address }}
      />
    </>
  );
}
