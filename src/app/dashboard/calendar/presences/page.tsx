import AbsencesPage from "../../absences/page";
export const metadata = { title: "Présences" };
export const dynamic = "force-dynamic";
export default function PresencePage({ searchParams }: { searchParams: { date?: string; site?: string } }) {
  return <AbsencesPage searchParams={{ vue: "planning", date: searchParams.date, site: searchParams.site }} />;
}
