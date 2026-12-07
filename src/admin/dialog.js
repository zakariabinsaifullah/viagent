/**
 * Popups: one look for every dialog, and a confirm dialog that stays open
 * (with the reason) when something goes wrong.
 */
import { Button, Modal, Notice } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

/**
 * @param {Object}     props
 * @param {string}     props.title    Title.
 * @param {Element}    props.icon     Optional picture before the title.
 * @param {string}     props.size     "small" | "medium".
 * @param {Element}    props.footer   Buttons, always in view.
 * @param {() => void} props.onClose  Close handler.
 * @param {Element}    props.children Content.
 */
export function Dialog( {
	title,
	icon,
	size = 'small',
	footer,
	onClose,
	children,
} ) {
	return (
		<Modal
			title={ title }
			icon={ icon }
			size={ size }
			className="viagent-modal"
			overlayClassName="viagent-modal-overlay"
			onRequestClose={ onClose }
		>
			<div className="viagent-modal__body">{ children }</div>
			<div className="viagent-modal__footer">{ footer }</div>
		</Modal>
	);
}

/**
 * Asks before doing something.
 *
 * @param {Object}              props
 * @param {string}              props.title         Question.
 * @param {string}              props.confirmLabel  What the main button does.
 * @param {boolean}             props.isDestructive Whether something is lost.
 * @param {() => Promise<void>} props.onConfirm     Does it. Rejects to show an error.
 * @param {() => void}          props.onClose       Close handler.
 * @param {Element}             props.children      What will happen.
 */
export function ConfirmDialog( {
	title,
	confirmLabel,
	isDestructive = false,
	onConfirm,
	onClose,
	children,
} ) {
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( null );

	const confirm = async () => {
		setBusy( true );
		setError( null );
		try {
			await onConfirm();
			onClose();
		} catch ( e ) {
			setError( e.message );
			setBusy( false );
		}
	};
	const close = () => ! busy && onClose();

	return (
		<Dialog
			title={ title }
			onClose={ close }
			footer={
				<>
					<Button
						__next40pxDefaultSize
						variant="tertiary"
						disabled={ busy }
						onClick={ close }
					>
						{ __( 'Cancel', 'viagent' ) }
					</Button>
					<Button
						__next40pxDefaultSize
						className="viagent-modal__confirm"
						variant="primary"
						isDestructive={ isDestructive }
						isBusy={ busy }
						disabled={ busy }
						accessibleWhenDisabled
						onClick={ confirm }
					>
						{ confirmLabel }
					</Button>
				</>
			}
		>
			{ children }
			{ error && (
				<Notice status="error" isDismissible={ false }>
					{ error }
				</Notice>
			) }
		</Dialog>
	);
}
