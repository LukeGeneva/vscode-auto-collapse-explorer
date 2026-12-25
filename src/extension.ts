import {
  commands,
  ConfigurationTarget,
  env,
  ExtensionContext,
  StatusBarAlignment,
  StatusBarItem,
  TabInputNotebook,
  TabInputNotebookDiff,
  TabInputText,
  TabInputTextDiff,
  TextEditor,
  TreeDataProvider,
  TreeView,
  Uri,
  window,
  workspace,
} from 'vscode';

const COLLAPSE = 'workbench.files.action.collapseExplorerFolders';
const REVEAL = 'revealInExplorer';
const FOCUS_EDITOR = 'workbench.action.focusActiveEditorGroup';
const TOGGLE = 'autoCollapseExplorer.toggle';
const SENTINEL_VIEW = 'autoCollapseExplorer.sentinel';
const NOTICE_STATE_KEY = 'autoCollapseExplorer.sentinelNoticeShown';
const CONFIG_SECTION = 'autoCollapseExplorer';
const README_URL =
  'https://github.com/LukeGeneva/vscode-auto-collapse-explorer#required-setup-keep-the-auto-collapse-explorer-section-expanded';

// The VS Code API has no way to ask whether the Explorer is showing, so we
// contribute an empty view to the Explorer container and read its visibility
// instead. A view is only visible while its container is the active viewlet.
let sentinel: TreeView<never> | undefined;
let statusBar: StatusBarItem | undefined;
let syncQueue: Promise<void> = Promise.resolve();

const emptyTreeDataProvider: TreeDataProvider<never> = {
  getChildren: () => [],
  getTreeItem: (element) => element,
};

export function activate(context: ExtensionContext) {
  sentinel = window.createTreeView(SENTINEL_VIEW, {
    treeDataProvider: emptyTreeDataProvider,
  });
  statusBar = window.createStatusBarItem(StatusBarAlignment.Right, 100);
  statusBar.command = TOGGLE;
  updateStatusBar();
  statusBar.show();

  context.subscriptions.push(sentinel);
  context.subscriptions.push(statusBar);
  context.subscriptions.push(
    window.onDidChangeActiveTextEditor(showOnlyCurrentFile)
  );
  context.subscriptions.push(
    window.tabGroups.onDidChangeTabs(() => {
      if (isEnabled() && keepOpenEditorsExpanded()) {
        enqueueSync();
      } else if (isEnabled() && collapseWhenNoEditors()) {
        void collapseIfNoOpenEditors();
      }
    })
  );
  context.subscriptions.push(commands.registerCommand(TOGGLE, toggleEnabled));
  context.subscriptions.push(
    workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration(`${CONFIG_SECTION}.enabled`)) {
        updateStatusBar();
      }
    })
  );

  showSentinelNoticeOnce(context);
}

export function isEnabled(): boolean {
  return workspace.getConfiguration(CONFIG_SECTION).get('enabled', true);
}

export function keepOpenEditorsExpanded(): boolean {
  return workspace
    .getConfiguration(CONFIG_SECTION)
    .get('keepOpenEditorsExpanded', false);
}

export function collapseWhenNoEditors(): boolean {
  return workspace
    .getConfiguration(CONFIG_SECTION)
    .get('collapseWhenNoEditors', false);
}

export function collectOpenFileUris(): Uri[] {
  const uris: Uri[] = [];
  const seen = new Set<string>();

  const add = (uri: Uri | undefined) => {
    if (!uri || uri.scheme !== 'file') {
      return;
    }
    const key = uri.toString();
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    uris.push(uri);
  };

  for (const group of window.tabGroups.all) {
    for (const tab of group.tabs) {
      const input = tab.input;
      if (input instanceof TabInputText) {
        add(input.uri);
      } else if (input instanceof TabInputTextDiff) {
        add(input.original);
        add(input.modified);
      } else if (input instanceof TabInputNotebook) {
        add(input.uri);
      } else if (input instanceof TabInputNotebookDiff) {
        add(input.original);
        add(input.modified);
      }
    }
  }

  return uris;
}

export function hasOpenFileTabs(): boolean {
  return collectOpenFileUris().length > 0;
}

function enqueueSync() {
  syncQueue = syncQueue.then(() => syncExplorer()).catch(() => undefined);
}

async function toggleEnabled() {
  await workspace
    .getConfiguration(CONFIG_SECTION)
    .update('enabled', !isEnabled(), ConfigurationTarget.Global);
}

function updateStatusBar() {
  if (!statusBar) {
    return;
  }
  const enabled = isEnabled();
  statusBar.text = enabled
    ? '$(fold) Auto-Collapse'
    : '$(circle-slash) Auto-Collapse';
  statusBar.tooltip = enabled
    ? 'Auto-Collapse Explorer is on. Click to turn it off.'
    : 'Auto-Collapse Explorer is off. Click to turn it on.';
}

// The empty section appears out of nowhere for anyone upgrading, so explain it
// once. We cannot tell a collapsed section apart from a closed sidebar, so this
// is shown on the first run after upgrading rather than when it goes quiet.
async function showSentinelNoticeOnce(context: ExtensionContext) {
  if (context.globalState.get(NOTICE_STATE_KEY)) return;
  await context.globalState.update(NOTICE_STATE_KEY, true);

  const learnMore = 'Learn more';
  const choice = await window.showInformationMessage(
    'Auto-Collapse Explorer added an empty "Auto-Collapse Explorer" section to ' +
      'the Explorer. Keep it expanded -- it is how the extension detects ' +
      'whether the Explorer is visible, so it no longer steals focus from ' +
      'Search and Source Control.',
    learnMore
  );

  if (choice === learnMore) {
    await env.openExternal(Uri.parse(README_URL));
  }
}

async function collapseIfNoOpenEditors() {
  if (!isEnabled()) return;
  if (!collapseWhenNoEditors()) return;
  if (hasOpenFileTabs()) return;
  // Another window opening a file must not pull focus away from this one.
  if (!window.state.focused) return;
  if (!sentinel?.visible) return;

  await commands.executeCommand(COLLAPSE);
}

async function showOnlyCurrentFile(textEditor: TextEditor | undefined) {
  if (!isEnabled()) return;

  if (keepOpenEditorsExpanded()) {
    enqueueSync();
    return;
  }

  if (textEditor?.document.uri.scheme !== 'file') {
    await collapseIfNoOpenEditors();
    return;
  }
  // Another window opening a file must not pull focus away from this one.
  if (!window.state.focused) return;
  if (!sentinel?.visible) return;

  await commands.executeCommand(COLLAPSE);
  await commands.executeCommand(REVEAL);
  await commands.executeCommand(FOCUS_EDITOR);
}

async function syncExplorer() {
  if (!isEnabled()) return;
  if (!keepOpenEditorsExpanded()) return;
  // Another window opening a file must not pull focus away from this one.
  if (!window.state.focused) return;
  if (!sentinel?.visible) return;

  const openFiles = collectOpenFileUris();
  const activeUri = window.activeTextEditor?.document.uri;
  if (openFiles.length === 0) {
    await commands.executeCommand(COLLAPSE);
    return;
  }

  await commands.executeCommand(COLLAPSE);

  for (const uri of openFiles) {
    if (activeUri && uri.toString() === activeUri.toString()) {
      continue;
    }
    await commands.executeCommand(REVEAL, uri);
  }

  if (activeUri?.scheme === 'file') {
    await commands.executeCommand(REVEAL, activeUri);
  }

  await commands.executeCommand(FOCUS_EDITOR);
}

export function deactivate() {
  sentinel = undefined;
  statusBar = undefined;
}
