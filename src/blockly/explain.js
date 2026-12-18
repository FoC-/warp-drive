import * as Blockly from "blockly/core";

/**
 * Explain mode support: when a block is selected (in the workspace or in the toolbox flyout), tell
 * `onBlock` its type. This is a separate listener from the main change listener, which ignores UI
 * events such as selection.
 *
 * @param {Blockly.WorkspaceSvg} workspace
 * @param {{ isOn: () => boolean, onBlock: (type: string) => void }} options
 * @returns {{ dispose: () => void }}
 */
export function attachExplain(workspace, { isOn, onBlock }) {
  const listenOn = (ws) => {
    const handler = (event) => {
      if (event.type !== Blockly.Events.SELECTED || !isOn() || !event.newElementId) return;
      const block = ws.getBlockById(event.newElementId);
      if (block) onBlock(block.type);
    };
    ws.addChangeListener(handler);
    return () => ws.removeChangeListener(handler);
  };
  const offs = [listenOn(workspace)];
  const flyoutWorkspace = workspace.getFlyout?.()?.getWorkspace?.();
  if (flyoutWorkspace) offs.push(listenOn(flyoutWorkspace));
  return { dispose: () => offs.forEach((off) => off()) };
}
