@mail @password-reset
Feature: The email of a password reset
  As a tester of a site
  I want to read the email a password reset sends
  So that I can follow its link and set a new password, the way a person does

  Scenario: The reset email reaches the account and its link sets a new password
    Given I am on "/forgot-password"
    When I fill in "Email address" with "editor@example.com"
    And I press "Send me a link"
    Then I should see "If an account uses this address, we sent it a link"
    And an email to "editor" with the subject "Reset your password" should arrive
    When I open the newest email to "editor" with the subject "Reset your password"
    Then the email subject should be "Reset your password"
    And the email should be from "noreply@example.org"
    And the email should be from "Webship Mail Demo"
    And the email should be sent to "editor@example.com"
    And the email body should contain "Hello Editor Test,"
    And the email should have a link "Reset my password"
    And the email should have a link to "/reset-password?token="
    When I follow the link "Reset my password" in the email
    Then I should see "Choose a new password"
    And I should see "For editor@example.com."
    When I fill in "New password" with "a-new-Password-42"
    And I fill in "Confirm the new password" with "a-new-Password-42"
    And I press "Change my password"
    Then I should see "The password of editor@example.com has been changed."

  Scenario: The reset email has an HTML part and a text part with the same link
    Given I am on "/forgot-password"
    When I fill in "Email address" with "administrator@example.com"
    And I press "Send me a link"
    And I open the newest email to "admin"
    Then the email should have an HTML part and a text part
    And the email text should contain "To choose a new password, open this link:"
    And the email HTML should contain "Reset my password"
    And the email HTML should not contain "<a href"
    And the email header "X-Webship-Demo" should be "password-reset"
    And the email header "Content-Type" should contain "multipart/alternative"
    And the email should have the header "Message-Id"
    And the email should not have the header "List-Unsubscribe"
    And the email should have no attachments
    And every link in the email should work

  Scenario: An address without an account gets no email
    Given I am on "/forgot-password"
    When I fill in "Email address" with "nobody@example.org"
    And I press "Send me a link"
    Then I should see "If an account uses this address, we sent it a link"
    And no email to "nobody@example.org" should arrive

  Scenario: A link of a reset email that was changed is refused
    Given I am on "/forgot-password"
    When I fill in "Email address" with "editor@example.com"
    And I press "Send me a link"
    And I open the newest email to "editor"
    And I follow the link to "/reset-password" in the email
    Then I should see "Choose a new password"
    When I go to "/reset-password?token=not-a-token"
    Then I should see "This link is not valid or has expired."
