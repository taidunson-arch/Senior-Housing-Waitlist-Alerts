import { Printer } from 'lucide-react';
import { createStored } from '@/lib/stored';

const packed = createStored<Record<string, boolean>>(
  'senior-housing:folder',
  {},
);

const PAPERS = [
  { id: 'id', title: 'Photo ID', text: 'Something current that shows your name and picture.' },
  { id: 'age', title: 'Proof of age', text: 'An ID or birth certificate that shows your date of birth.' },
  { id: 'income', title: 'Income statements', text: 'Letters or statements for each kind of income, such as Social Security, a pension or wages.' },
  { id: 'bank', title: 'Bank and savings statements', text: 'Recent statements for each account. Properties often ask about savings as well as income.' },
  { id: 'tax', title: 'Latest tax return', text: 'If you file one. If you do not, ask the property what they accept.' },
  { id: 'rental', title: 'Rental history', text: 'Where you have lived, the dates, and how to reach each landlord.' },
  { id: 'contacts', title: 'A helper’s contact details', text: 'A relative or friend the property may contact, if you want one.' },
];

const STEPS = [
  { title: 'Open the official source', text: 'Read the property’s own page first. Confirm that applications are open and how they want to receive them.' },
  { title: 'Confirm you qualify', text: 'Ask about the age rule and the income limit for one person living alone. They differ from place to place.' },
  { title: 'Apply promptly', text: 'Some lists close quickly, and some use a lottery. Ask which one it is, and when it closes.' },
  { title: 'Keep a copy', text: 'Save the application and any confirmation number. Write down the date and who you spoke to.' },
  { title: 'Answer every letter and call', text: 'A missed reply can cost you your place. Tell the property if your address or phone number changes.' },
];

const QUESTIONS = [
  'What is the youngest age you accept?',
  'What are the lowest and highest incomes you accept for one person?',
  'How much is the rent, and what does it include?',
  'Is it a lottery, or first come, first served?',
  'How long might the wait be?',
  'Is there an elevator, and are there homes without steps?',
  'How will you contact me, and how soon must I reply?',
];

export default function Prepare() {
  const done = packed.use();
  const count = PAPERS.filter((p) => done[p.id]).length;

  return (
    <>
      <div className="shell grid items-center gap-8 py-10 md:grid-cols-[1.200fr_1fr] md:gap-14 md:py-14">
        <div>
          <h1 className="text-4xl md:text-5xl">Have your folder ready</h1>
          <p className="mb-6 mt-4 text-lg">
            When a place opens, you may not have long. Gathering papers now
            means you can apply calmly. This is general guidance, so each
            property’s own instructions come first.
          </p>
          <button
            type="button"
            className="btn btn-line no-print"
            onClick={() => window.print()}
            data-testid="button-print"
          >
            <Printer aria-hidden="true" />
            Print this page
          </button>
        </div>
        <img
          src={`${import.meta.env.BASE_URL}images/ready-folder.jpg`}
          alt="A folder of papers, glasses and keys on a kitchen table beneath a lamp"
          className="no-print aspect-[5/3] w-full rounded bg-[hsl(214_36%_48%)] object-cover md:aspect-square"
        />
      </div>

      <section className="bg-card py-12" aria-labelledby="papers-heading">
        <div className="shell">
          <h2 id="papers-heading" className="text-3xl md:text-4xl">
            Papers often asked for
          </h2>
          <p className="mb-6 mt-3 text-lg" role="status" data-testid="text-papers-count">
            {count === PAPERS.length
              ? 'Your folder is packed. Refresh older statements before you apply.'
              : `${count} of ${PAPERS.length} in the folder. Tick each one as you find it.`}
          </p>
          <ul>
            {PAPERS.map((paper) => (
              <li key={paper.id} className="border-t-2 border-border">
                <label className="flex cursor-pointer gap-5 py-5 hover:bg-background">
                  <input
                    type="checkbox"
                    checked={Boolean(done[paper.id])}
                    onChange={(e) =>
                      packed.set({ ...done, [paper.id]: e.target.checked })
                    }
                    className="mt-0.5 size-8 shrink-0 accent-[hsl(var(--primary))]"
                    data-testid={`checkbox-paper-${paper.id}`}
                  />
                  <span>
                    <span className="block text-xl font-bold">{paper.title}</span>
                    {paper.text}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="shell py-14" aria-labelledby="steps-heading">
        <h2 id="steps-heading" className="text-3xl md:text-4xl">
          When a place opens
        </h2>
        <ol className="mt-8 max-w-3xl">
          {STEPS.map((step, i) => (
            <li key={step.title} className="grid grid-cols-[3rem_1fr] gap-4 pb-8 last:pb-0">
              <span aria-hidden="true" className="font-serif text-4xl leading-none">
                {i + 1}
              </span>
              <div>
                <h3 className="text-2xl">{step.title}</h3>
                <p className="mt-1 text-lg">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-accent py-12" aria-labelledby="ask-heading">
        <div className="shell grid gap-8 md:grid-cols-[1fr_1.600fr] md:gap-14">
          <div>
            <h2 id="ask-heading" className="text-3xl md:text-4xl">
              Questions for the property
            </h2>
            <p className="mt-3 text-lg">
              Keep these by the phone and write the answers down.
            </p>
          </div>
          <ul className="text-xl">
            {QUESTIONS.map((q) => (
              <li key={q} className="border-b-2 border-primary/25 py-3 first:pt-0">
                {q}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="shell grid gap-10 py-14 md:grid-cols-2 md:gap-14">
        <div>
          <h2 className="text-3xl">Stay on the safe side</h2>
          <p className="mt-3 text-lg">
            Be wary of anyone who promises to move you up a list for money. Find
            the property’s contact details on its official page, and confirm any
            fee with them before you pay or share your Social Security number.
          </p>
        </div>
        <div>
          <h2 className="text-3xl">If you are helping a relative</h2>
          <p className="mt-3 text-lg">
            Agree who checks this page and who opens the mail. Ask the property
            what permission they need to speak with you, and apply to more than
            one place if your relative would be happy in each.
          </p>
        </div>
      </section>
    </>
  );
}
