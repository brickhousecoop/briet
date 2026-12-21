export const brietStructure = (S) => {
  S.list()
    .title('BRIET Catalog')
    .items([
      S.listItem()
        .title('Market Settings')
        .child(
          S.document()
            .schemaType('marketSettings')
            .documentId('eca1ce22-f0bf-4205-88e6-3733d723bf05')),
        ...S.documentTypeListItems().filter(
          listItem => !['eca1ce22-f0bf-4205-88e6-3733d723bf05'].includes(listItem.getId())
        )
    ])
}
