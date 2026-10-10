<?php
/**
 * Form tools for Contact Form 7, WPForms and Gravity Forms: list forms with
 * their embed codes and read their fields. Submitted entries are personal
 * data and are not exposed to AI apps.
 *
 * @package Viagent
 */

namespace Viagent\Integrations;

use Viagent\Abilities\Abilities;
use WP_Error;

defined( 'ABSPATH' ) || exit;

/**
 * Forms integration.
 */
class Forms {

	const CATEGORY = 'viagent-forms';

	/**
	 * Active form plugins, keyed by provider slug.
	 *
	 * @return array<string,string> Slug => name.
	 */
	public static function providers() {
		$providers = array();
		if ( class_exists( 'WPCF7_ContactForm' ) ) {
			$providers['cf7'] = 'Contact Form 7';
		}
		if ( function_exists( 'wpforms' ) ) {
			$providers['wpforms'] = 'WPForms';
		}
		if ( class_exists( 'GFAPI' ) ) {
			$providers['gravityforms'] = 'Gravity Forms';
		}
		return $providers;
	}

	/**
	 * Registers hooks.
	 */
	public static function init() {
		add_filter( 'viagent_tool_summaries', array( self::class, 'summaries' ) );
		add_filter( 'viagent_instructions', array( self::class, 'instructions' ) );
	}

	/**
	 * Registers the ability category.
	 */
	public static function register_categories() {
		wp_register_ability_category(
			self::CATEGORY,
			array(
				'label'       => __( 'Forms', 'viagent' ),
				/* translators: %s: form plugin names */
				'description' => sprintf( __( 'Forms from %s.', 'viagent' ), implode( ', ', self::providers() ) ),
			)
		);
	}

	/**
	 * Tells AI apps about the form tools.
	 *
	 * @param string[] $lines Instruction lines.
	 * @return string[]
	 */
	public static function instructions( $lines ) {
		$lines[] = sprintf( 'Forms (%s): use list_forms to find forms and their embed code (put it in a page with a shortcode block), and get_form for fields.', implode( ', ', self::providers() ) );
		return $lines;
	}

	/**
	 * Registers abilities.
	 */
	public static function register() {
		$provider = array(
			'type'        => 'string',
			'enum'        => array_keys( self::providers() ),
			'description' => __( 'Form plugin, as returned by list_forms.', 'viagent' ),
		);
		$id       = array(
			'type'    => 'integer',
			'minimum' => 1,
		);

		Abilities::add(
			'list-forms',
			array(
				'category'    => self::CATEGORY,
				'label'       => __( 'List forms', 'viagent' ),
				'description' => __( 'Lists all forms from the active form plugins with their field count, number of stored entries and the shortcode to embed them in a page.', 'viagent' ),
				'execute'     => array( self::class, 'list_forms' ),
				'permission'  => 'edit_posts',
				'meta'        => Abilities::read_meta(),
			)
		);

		Abilities::add(
			'get-form',
			array(
				'category'    => self::CATEGORY,
				'label'       => __( 'Get form', 'viagent' ),
				'description' => __( 'Gets a form\'s fields (label, type, required, choices) and embed code.', 'viagent' ),
				'input'       => array(
					'provider' => $provider,
					'form_id'  => $id,
				),
				'required'    => array( 'provider', 'form_id' ),
				'execute'     => array( self::class, 'get_form' ),
				'permission'  => 'edit_posts',
				'meta'        => Abilities::read_meta(),
			)
		);
	}

	/**
	 * Lists forms of every provider.
	 *
	 * @return array
	 */
	public static function list_forms() {
		$forms = array();
		foreach ( array_keys( self::providers() ) as $provider ) {
			foreach ( call_user_func( array( self::class, $provider . '_forms' ) ) as $form ) {
				$forms[] = array_merge( array( 'provider' => $provider ), $form );
			}
		}
		return $forms;
	}

	/**
	 * Gets one form.
	 *
	 * @param array $input Input.
	 * @return array|WP_Error
	 */
	public static function get_form( $input ) {
		$form = call_user_func( array( self::class, $input['provider'] . '_form' ), (int) $input['form_id'] );
		return is_wp_error( $form ) ? $form : array_merge( array( 'provider' => $input['provider'] ), $form );
	}

	// Contact Form 7 (+ Flamingo).

	/**
	 * CF7 forms.
	 *
	 * @return array[]
	 */
	private static function cf7_forms() {
		$forms = array();
		foreach ( \WPCF7_ContactForm::find( array( 'posts_per_page' => -1 ) ) as $form ) {
			$forms[] = array(
				'id'      => $form->id(),
				'title'   => $form->title(),
				'fields'  => count( self::cf7_fields( $form ) ),
				'entries' => self::cf7_entry_count( $form->id() ),
				'embed'   => $form->shortcode(),
			);
		}
		return $forms;
	}

	/**
	 * CF7 input fields (submit buttons and quiz answers excluded).
	 *
	 * @param \WPCF7_ContactForm $form Form.
	 * @return array[]
	 */
	private static function cf7_fields( $form ) {
		$fields = array();
		foreach ( $form->scan_form_tags() as $tag ) {
			if ( '' === $tag->name || in_array( $tag->basetype, array( 'submit', 'quiz' ), true ) ) {
				continue;
			}
			$field = array(
				'name'     => $tag->name,
				'type'     => $tag->basetype,
				'required' => $tag->is_required(),
			);
			if ( ! empty( $tag->values ) && in_array( $tag->basetype, array( 'select', 'checkbox', 'radio' ), true ) ) {
				$field['choices'] = $tag->values;
			}
			$fields[] = $field;
		}
		return $fields;
	}

	/**
	 * One CF7 form.
	 *
	 * @param int $id Form ID.
	 * @return array|WP_Error
	 */
	private static function cf7_form( $id ) {
		$form = \WPCF7_ContactForm::get_instance( $id );
		if ( ! $form ) {
			return new WP_Error( 'viagent_not_found', __( 'No Contact Form 7 form found with that ID.', 'viagent' ) );
		}
		return array(
			'id'     => $form->id(),
			'title'  => $form->title(),
			'fields' => self::cf7_fields( $form ),
			'embed'  => $form->shortcode(),
			'email'  => $form->prop( 'mail' )['recipient'] ?? '',
		);
	}

	/**
	 * Flamingo channel that stores a CF7 form's entries.
	 *
	 * @param int $form_id Form ID.
	 * @return int
	 */
	private static function cf7_channel( $form_id ) {
		$meta = get_post_meta( $form_id, '_flamingo', true );
		return (int) ( $meta['channel'] ?? 0 );
	}

	/**
	 * Number of stored CF7 entries, or null without Flamingo.
	 *
	 * @param int $form_id Form ID.
	 * @return int|null
	 */
	private static function cf7_entry_count( $form_id ) {
		if ( ! class_exists( 'Flamingo_Inbound_Message' ) ) {
			return null;
		}
		$channel = self::cf7_channel( $form_id );
		return $channel ? (int) \Flamingo_Inbound_Message::count( array( 'channel_id' => $channel ) ) : 0;
	}

	// WPForms.

	/**
	 * Decoded WPForms form data.
	 *
	 * @param \WP_Post $post Form post.
	 * @return array
	 */
	private static function wpforms_data( $post ) {
		$data = function_exists( 'wpforms_decode' ) ? wpforms_decode( $post->post_content ) : json_decode( $post->post_content, true );
		return is_array( $data ) ? $data : array();
	}

	/**
	 * WPForms fields.
	 *
	 * @param array $data Form data.
	 * @return array[]
	 */
	private static function wpforms_fields( array $data ) {
		$fields = array();
		foreach ( (array) ( $data['fields'] ?? array() ) as $field ) {
			$item = array(
				'id'       => (int) $field['id'],
				'label'    => $field['label'] ?? '',
				'type'     => $field['type'] ?? '',
				'required' => ! empty( $field['required'] ),
			);
			if ( ! empty( $field['choices'] ) ) {
				$item['choices'] = array_values( wp_list_pluck( $field['choices'], 'label' ) );
			}
			$fields[] = $item;
		}
		return $fields;
	}

	/**
	 * WPForms entry handler (Pro only), or null.
	 *
	 * @return object|null
	 */
	private static function wpforms_entry_handler() {
		$handler = method_exists( wpforms(), 'get' ) ? wpforms()->get( 'entry' ) : null;
		return is_object( $handler ) && method_exists( $handler, 'get_entries' ) ? $handler : null;
	}

	/**
	 * WPForms forms.
	 *
	 * @return array[]
	 */
	private static function wpforms_forms() {
		$handler = self::wpforms_entry_handler();
		$posts   = get_posts(
			array(
				'post_type'      => 'wpforms',
				'post_status'    => 'publish',
				'posts_per_page' => -1,
			)
		);

		$forms = array();
		foreach ( $posts as $post ) {
			$forms[] = array(
				'id'      => $post->ID,
				'title'   => $post->post_title,
				'fields'  => count( self::wpforms_fields( self::wpforms_data( $post ) ) ),
				'entries' => $handler ? (int) $handler->get_entries(
					array(
						'form_id' => $post->ID,
						'number'  => -1,
					),
					true
				) : null,
				'embed'   => sprintf( '[wpforms id="%d"]', $post->ID ),
			);
		}
		return $forms;
	}

	/**
	 * One WPForms form.
	 *
	 * @param int $id Form ID.
	 * @return array|WP_Error
	 */
	private static function wpforms_form( $id ) {
		$post = get_post( $id );
		if ( ! $post || 'wpforms' !== $post->post_type ) {
			return new WP_Error( 'viagent_not_found', __( 'No WPForms form found with that ID.', 'viagent' ) );
		}
		return array(
			'id'     => $post->ID,
			'title'  => $post->post_title,
			'fields' => self::wpforms_fields( self::wpforms_data( $post ) ),
			'embed'  => sprintf( '[wpforms id="%d"]', $post->ID ),
		);
	}

	// Gravity Forms.

	/**
	 * Gravity Forms fields.
	 *
	 * @param array $form Form.
	 * @return array[]
	 */
	private static function gravityforms_fields( array $form ) {
		$fields = array();
		foreach ( (array) $form['fields'] as $field ) {
			if ( in_array( $field->type, array( 'section', 'page', 'html', 'captcha' ), true ) ) {
				continue;
			}
			$item = array(
				'id'       => $field->id,
				'label'    => $field->label,
				'type'     => $field->type,
				'required' => (bool) $field->isRequired, // phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- Gravity Forms API.
			);
			if ( ! empty( $field->choices ) ) {
				$item['choices'] = array_values( wp_list_pluck( $field->choices, 'text' ) );
			}
			$fields[] = $item;
		}
		return $fields;
	}

	/**
	 * Gravity Forms forms.
	 *
	 * @return array[]
	 */
	private static function gravityforms_forms() {
		$forms = array();
		foreach ( \GFAPI::get_forms() as $form ) {
			$forms[] = array(
				'id'      => (int) $form['id'],
				'title'   => $form['title'],
				'fields'  => count( self::gravityforms_fields( $form ) ),
				'entries' => (int) \GFAPI::count_entries( $form['id'] ),
				'embed'   => sprintf( '[gravityform id="%d" title="false"]', $form['id'] ),
			);
		}
		return $forms;
	}

	/**
	 * One Gravity Forms form.
	 *
	 * @param int $id Form ID.
	 * @return array|WP_Error
	 */
	private static function gravityforms_form( $id ) {
		$form = \GFAPI::get_form( $id );
		if ( ! $form ) {
			return new WP_Error( 'viagent_not_found', __( 'No Gravity Forms form found with that ID.', 'viagent' ) );
		}
		return array(
			'id'     => (int) $form['id'],
			'title'  => $form['title'],
			'fields' => self::gravityforms_fields( $form ),
			'embed'  => sprintf( '[gravityform id="%d" title="false"]', $form['id'] ),
		);
	}

	/**
	 * Tool summaries for the Tools screen.
	 *
	 * @param array $summaries Summaries.
	 * @return array
	 */
	public static function summaries( $summaries ) {
		return array_merge(
			$summaries,
			array(
				'list_forms' => __( 'See your forms and how to add them to a page.', 'viagent' ),
				'get_form'   => __( 'See the fields of a form.', 'viagent' ),
			)
		);
	}
}
