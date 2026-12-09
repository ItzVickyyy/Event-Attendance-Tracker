export const downloadTemplate = () => {
  const csv =
    "Email,First Name,Middle Initial,Last Name,Extension,Academic Year,Section" +
    String.fromCharCode(10)
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8;" }),
  )
  const link = document.createElement("a")
  link.href = url
  link.download = "Class_Representative_Import_Template.csv"
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
