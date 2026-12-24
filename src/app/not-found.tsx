import SiteLayout from "./(site)/layout";
import NotFound from "./(site)/not-found";

/** An address that leads nowhere: the same page, with the site around it. */
export default function RootNotFound() {
  return (
    <SiteLayout>
      <NotFound />
    </SiteLayout>
  );
}
