import * as assert from 'assert';
import * as path from 'path';
import * as vscode from 'vscode';
import {
  collapseWhenNoEditors,
  collectOpenFileUris,
  hasOpenFileTabs,
  isEnabled,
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

  suiteTeardown(async () => {
    await vscode.workspace
      .getConfiguration('autoCollapseExplorer')
      .update('enabled', undefined, vscode.ConfigurationTarget.Global);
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

  test('enabled defaults to true', () => {
    assert.strictEqual(isEnabled(), true);
    assert.strictEqual(
      vscode.workspace.getConfiguration('autoCollapseExplorer').get('enabled'),
      true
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

  test('toggle command turns collapsing off and on', async () => {
    const commands = await vscode.commands.getCommands(true);
    assert.ok(commands.includes('autoCollapseExplorer.toggle'));

    await vscode.commands.executeCommand('autoCollapseExplorer.toggle');
    assert.strictEqual(isEnabled(), false);

    await vscode.commands.executeCommand('autoCollapseExplorer.toggle');
    assert.strictEqual(isEnabled(), true);
  });
});
