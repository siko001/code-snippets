import Workspace from "@/workspace/Workspace";
export const metadata = { title: "My snippets" };
export default function Page() {
  return <Workspace initialCategory="personal" />;
}
