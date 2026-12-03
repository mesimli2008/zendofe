import ProfileAvatar from '../dahsboard/ProfileAvatar'; // Reuses the existing profile icon and behavior.
import PersonalPanels from '../PersonalPanels'; // Reuses notifications and messages across page headers.

export default function Header({ // Provides one header shell for all application pages.
  className, // Applies the page's existing header styles.
  title, // Supplies an optional page heading.
  subtitle, // Supplies an optional heading description.
  titleId, // Preserves heading associations used by accessibility labels.
  titleClassName, // Applies existing title wrapper styles.
  actions, // Renders page-specific actions beside the heading.
  searchContent, // Accepts each page's existing search control.
  leadingContent, // Renders optional content before the heading.
  notifications, // Supplies shared notification and message panel properties.
  profile, // Supplies shared profile avatar properties.
  headerUserClassName, // Preserves the existing right-side user wrapper styles.
  userDetails, // Supplies optional profile name and role text.
}) {
  return (
    <header className={className}> {/* Keeps each page's existing header class. */}
      {searchContent} {/* Renders the page's existing search control. */}
      {leadingContent} {/* Renders optional content before the page title. */}
      {(title || subtitle) && ( /* Adds a heading only when a page supplies one. */
        <div className={titleClassName}> {/* Retains page-specific heading layout styles. */}
          {title && <h1 id={titleId}>{title}</h1>} {/* Renders the accessible page title. */}
          {subtitle && <p>{subtitle}</p>} {/* Renders the optional heading description. */}
        </div>
      )}
      {actions} {/* Places page-specific buttons or summary content after the title. */}
      {headerUserClassName && ( /* Renders shared profile controls in their existing wrapper. */
        <div className={headerUserClassName}> {/* Preserves page-specific profile alignment. */}
          {notifications && <PersonalPanels {...notifications} />} {/* Shows notifications and messages when provided. */}
          {profile && <ProfileAvatar {...profile} />} {/* Shows the shared profile avatar when provided. */}
          {userDetails && ( /* Adds the optional signed-in user's name and role. */
            <div className={userDetails.className}> {/* Keeps the existing user-details styling. */}
              <strong>{userDetails.name}</strong> {/* Displays the user's name. */}
              <span>{userDetails.position}</span> {/* Displays the user's role. */}
            </div>
          )}
        </div>
      )}
    </header>
  );
}
