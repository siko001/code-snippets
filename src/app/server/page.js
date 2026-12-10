import ServerSnippets from "@/app/components/server/ServerSnippets";
import Script from 'next/script';
export default function ServerPage() {

  const embedCode = `
    <iframe 
      id="booking-widget-iframe"
      src="http://localhost:6969/book/banana-ride"
      width="100%" 
      height="800px"
      allow="payment"
      style="border: none; min-height: 400px;"
    ></iframe>
  `;

  return (
    <div className="w-full">
      <ServerSnippets />
      <footer className="mx-auto mt-10 max-w-4xl text-center text-sm leading-7">
        Snippets collected by{" "}
        <a className="font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4" href="https://neilmallia.com/">Neil Mallia</a>,
        co-founder of{" "}
        <a className="font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4" href="https://atxdigital.mt/">ATX Digital</a>.
      </footer>


      {/* <div className="mt-40">
        <div>
          <div dangerouslySetInnerHTML={{ __html: embedCode }} />
          <Script src="http://localhost:6969/booking-widget.js" strategy="afterInteractive" />
        </div>
      </div> */}
    </div>
  );
}
