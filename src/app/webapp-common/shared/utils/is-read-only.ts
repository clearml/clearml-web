export const isReadOnly = (item: {id?: string; company?: {id?: string}; readOnly?: boolean} | null | undefined) => {
  if (item?.id === '*') {
    return false;
  }
  return (!item?.company?.id) || (!!item?.readOnly);
};
