import ts from 'typescript'

// Inspect emitted declarations in each consumer's library and reference context.
export function declarations(file) {
  const config = ts.getParsedCommandLineOfConfigFile(
    file,
    { skipLibCheck: false },
    ts.sys,
  )
  const outputs = /^(domains|packages)\//.test(file)
    ? config.fileNames
        .flatMap((f) =>
          ts.getOutputFileNames(config, f, !ts.sys.useCaseSensitiveFileNames),
        )
        // The words of the app are part of its types.
        .filter((f) => /\.(d\.[cm]?ts|json)$/.test(f))
    : []
  if (!outputs.length && !config.projectReferences?.length) return
  const program = ts.createProgram({
    rootNames: [...config.fileNames, ...outputs],
    options: config.options,
    projectReferences: config.projectReferences,
  })
  const emitted = program
    .getSourceFiles()
    .filter((s) => s.isDeclarationFile && s.fileName.includes('/.types/'))
  if (!emitted.length || outputs.some((f) => !program.getSourceFile(f)))
    throw Error('TS_EMIT ' + file)
  const diagnostics = emitted.flatMap((s) => [
    ...program.getSyntacticDiagnostics(s),
    ...program.getSemanticDiagnostics(s),
  ])
  if (diagnostics.length)
    throw Error(
      ts.formatDiagnostics(diagnostics, {
        ...ts.sys,
        getCanonicalFileName: (f) => f,
        getNewLine: () => '\n',
      }),
    )
}
