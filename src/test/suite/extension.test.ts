import * as assert from 'assert';
import * as path from 'path';
import * as vscode from 'vscode';
import {
  collapseWhenNoEditors,
  collectOpenFileUris,
  hasOpenFileTabs,
  keepOpenEditorsExpanded,
} from '../../extension';

suite('Extension Test Suite', () => {
  suiteSetup(async () => {
    const extension = vscode.extensions.getExtension(
      'lukegeneva.auto-collapse-explorer'
    );
    assert.ok(extension, 'extension should be present');
    await extension.activate();
  });

  test('keepOpenEditorsExpanded defaults to false', () => {
    assert.strictEqual(keepOpenEditorsExpanded(), false);
    assert.strictEqual(
      vscode.workspace
        .getConfiguration('autoCollapseExplorer')
        .get('keepOpenEditorsExpanded'),
      false
    );
  });

  test('collapseWhenNoEditors defaults to false', () => {
    assert.strictEqual(collapseWhenNoEditors(), false);
    assert.strictEqual(
      vscode.workspace
        .getConfiguration('autoCollapseExplorer')
        .get('collapseWhenNoEditors'),
      false
    );
  });

  test('collectOpenFileUris includes opened workspace files', async () => {
    const readme = vscode.Uri.file(path.resolve(__dirname, '../../../README.md'));
    const pkg = vscode.Uri.file(path.resolve(__dirname, '../../../package.json'));

    await vscode.commands.executeCommand('vscode.open', readme);
    await vscode.commands.executeCommand('vscode.open', pkg);

    const uris = collectOpenFileUris().map((uri) => uri.fsPath);
    assert.ok(uris.includes(readme.fsPath), 'README.md should be collected');
    assert.ok(uris.includes(pkg.fsPath), 'package.json should be collected');
    assert.strictEqual(hasOpenFileTabs(), true);
  });
});
