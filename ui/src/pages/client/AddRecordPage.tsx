import { type AddProductRequest, type ProductDoc } from '@credo/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { putDoc } from '../../copies';
import { failedWords } from '../../failedWords';
import { useListFields } from '../../listFields';
import type { PageProps } from '../../page';
import { ProductForm } from '../../parts/ProductForm';
import { PageShell } from '../../parts/PageShell';
import { newId } from '../../ids';
import { beforeState } from '../../useBefore';
import { useSave } from '../../useSave';
import { RecordSections } from '../../components/organisms/SectionCard';
import { FormMessage } from '../../components/molecules/FormMessage';

/** No product yet: the form of a product's page with nothing in it, the stock switch on, as an import's blank stock cell reads. */
const BLANK_PRODUCT: ProductDoc = {
  v: '',
  record: { id: '', code: '', name: '', unit: '', price: 0, stocked: true, extra: {} },
};

type ProductValues = Omit<AddProductRequest, 'code' | 'id'>;

/**
 * Adding a product: its form with the code box open, over no version (the customers' add is
 * `AddCustomerDialog`, over their list, until the products take the same step).
 * Whoever may add types the rest and, if they wish, the code (left empty, the server makes it);
 * the add's rule for a code is the rule here, and a code the list already holds is refused with
 * every box as typed. The stock switch
 * starts on, as the import reads a blank stock cell (`readStocked`), so the two ways in agree on a
 * product nobody said anything about; its unit and price are asked, as the import asks them. A
 * product added is put into the list's copy and opens on its own page.
 */
export function AddRecordPage(page: PageProps) {
  const { api } = page;
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { busy, outcome, detail, run } = useSave<null>(page);
  // The form takes its boxes once, as it is drawn: the page waits for the fields' copy, answered or failed.
  const { fields, answered } = useListFields('products', page);
  /** The code typed is one the list already holds. */
  const [taken, setTaken] = useState(false);
  /** The add's own id, made as the form opens and sent at every press: a press again after a lost answer is the same product. */
  const [id] = useState(newId);

  async function add(values: ProductValues, code: string) {
    setTaken(false);
    const done = await run(async () => {
      const result = await api.addProduct({ id, ...(code ? { code } : {}), ...values });
      if (result.kind === 'taken') return { kind: 'taken' } as const;
      // Saved by an earlier press with other content: the copy takes it as it is, and the page says so.
      if (result.kind === 'already') {
        putDoc(client, 'products', result.current);
        return { kind: 'already', id: result.current.record.id } as const;
      }
      putDoc(client, 'products', result.doc, result.copy);
      return { kind: 'added', id: result.doc.record.id } as const;
    });
    if (done?.kind === 'taken') setTaken(true);
    else if (done) {
      void navigate(
        `/products/${done.id}`,
        done.kind === 'already' ? beforeState('saved') : undefined,
      );
    }
  }

  return (
    <PageShell
      title={t('lists.products.newTitle')}
      back={{ href: '/products', children: t('lists.products.back') }}
      subtitle={t('lists.products.newIntro')}
      status={answered ? 'ready' : 'loading'}
    >
      {taken && <FormMessage kind="warning">{t('lists.products.codeTaken')}</FormMessage>}
      {outcome !== null && (
        <FormMessage kind="error">
          {outcome.kind === 'forbidden'
            ? t('lists.products.createForbidden')
            : failedWords(t, t('lists.products.createFailed'), detail)}
        </FormMessage>
      )}
      <RecordSections editing>
        <ProductForm
          doc={BLANK_PRODUCT}
          fields={fields}
          editable
          saving={busy}
          adding={{ taken, onCancel: () => void navigate('/products') }}
          onSave={(values, code) => void add(values, code)}
        />
      </RecordSections>
    </PageShell>
  );
}
