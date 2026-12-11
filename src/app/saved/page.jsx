import Workspace from "@/workspace/Workspace";
export const metadata = { title: "Saved snippets" };
export default function Page() {
  return <Workspace initialCategory="saved" />;
}
