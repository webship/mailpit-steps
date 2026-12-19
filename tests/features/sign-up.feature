@mail @sign-up
Feature: The email of a sign-up
  As a tester of a site
  I want to read the email a sign-up sends
  So that I can confirm the address with its link

  Scenario: The confirmation email greets the person and its link confirms the address
    Given I am on "/sign-up"
    When I fill in "Name" with "Visitor Test"
    And I fill in "Email address" with "visitor@example.org"
    And I press "Create my account"
    Then I should see "We sent a link to visitor@example.org."
    When I open the newest email to "visitor@example.org" with the subject "Confirm your address"
    Then the email subject should contain "Confirm"
    And the email subject should not contain "Reset"
    And the email body should contain "Thank you for signing up."
    And the email text should contain "The link works for one hour."
    And the email HTML should contain "Confirm my address"
    And the email should not have a link "Unsubscribe"
    When I follow the link to "/confirm?token=" in the email
    Then I should see "Your address visitor@example.org is confirmed."

  Scenario: The first link of the email is the confirmation link
    Given I am on "/sign-up"
    When I fill in "Name" with "Second Visitor"
    And I fill in "Email address" with "second.visitor@example.org"
    And I press "Create my account"
    And I open the newest email to "second.visitor@example.org"
    And I follow the first link in the email
    Then I should see "Your address second.visitor@example.org is confirmed."

  Scenario: A refused sign-up sends no email
    Given I am on "/sign-up"
    When I fill in "Name" with "Visitor Test"
    And I fill in "Email address" with "not-an-address"
    And I press "Create my account"
    Then I should see "Email address is not valid."
    And no email to "visitor@example.org" should arrive

  Scenario: Two sign-ups to one address send two emails
    Given I am on "/sign-up"
    When I fill in "Name" with "Twice Visitor"
    And I fill in "Email address" with "twice@example.org"
    And I press "Create my account"
    And I go to "/sign-up"
    And I fill in "Name" with "Twice Visitor"
    And I fill in "Email address" with "twice@example.org"
    And I press "Create my account"
    Then 2 emails to "twice@example.org" should have arrived
    And no emails to "once@example.org" should have arrived
